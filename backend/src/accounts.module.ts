import "dotenv/config";
import { agendaChange, saveAgenda } from "./agenda.js";
import { UseGuards, type ExecutionContext } from "@nestjs/common";
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpException,
  Injectable,
  Module,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import type { OnModuleDestroy } from "@nestjs/common";
import type { Request, Response } from "express";
import { generateSecret, verifySync } from "otplib";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import {
  Param,
  UploadedFile,
  UseInterceptors,
  NotFoundException,
  StreamableFile,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";

const credentials = z
  .object({
    email: z.string().trim().max(254).email().toLowerCase(),
    password: z.string().min(15).max(128),
  })
  .strict();
const registration = credentials.extend({
  name: z.string().trim().min(2).max(80),
});
const profile = { id: true, name: true, email: true } as const;
const issuer = "recruitflow-api";
const audience = "recruitflow-web";
const cookie = "rf_session";
const ttl = 60 * 60;
const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api/auth",
} as const;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });
}

const stageSchema = z.enum([
  "Applied",
  "Screening",
  "Interview",
  "Offer",
  "Hired",
  "Rejected",
]);
const otpSchema = z
  .string()
  .regex(/^(?:[0-9]{6})?$/)
  .optional();
const digest = (key: string) => createHash("sha256").update(key).digest("hex");
function verifyCode(
  secret: string,
  token: string | undefined,
  lastStep: number | null,
) {
  if (!token) throw new UnauthorizedException();
  const result = verifySync({ secret, token });
  if (
    !result.valid ||
    !("timeStep" in result) ||
    result.timeStep <= (lastStep ?? -1)
  )
    throw new UnauthorizedException();
  return result.timeStep;
}
async function checkPassword(password: string, encoded?: string) {
  const [, salt, stored] = encoded?.split(":") ?? ["", "", ""];
  const hash = await derive(
    password,
    salt ? Buffer.from(salt, "hex") : randomBytes(16),
  );
  const expected = Buffer.from(stored, "hex");
  if (
    !encoded ||
    hash.length !== expected.length ||
    !timingSafeEqual(hash, expected)
  )
    throw new UnauthorizedException();
}

@Injectable()
class Accounts implements OnModuleDestroy {
  private connection?: PrismaClient;
  private attempts = new Map<string, { until: number; count: number }>();
  private active = 0;

  get db() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString)
      throw new ServiceUnavailableException("Database not configured");
    return (this.connection ??= new PrismaClient({
      adapter: new PrismaPg({
        connectionString,
        connectionTimeoutMillis: 4000,
      }),
    }));
  }
  get secret() {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32)
      throw new ServiceUnavailableException("Session signing not configured");
    return new TextEncoder().encode(secret);
  }
  async onModuleDestroy() {
    await this.connection?.$disconnect();
  }

  async limited<T>(req: Request, action: () => Promise<T>): Promise<T> {
    const ip = req.ip ?? "local";
    const now = Date.now();
    for (const [id, limit] of this.attempts)
      if (limit.until <= now) this.attempts.delete(id);
    const item = this.attempts.get(ip) ?? { count: 0, until: now + 60000 };
    if (++item.count > 12 || this.active >= 4)
      throw new HttpException("Try again later", 429);
    this.attempts.set(ip, item);
    this.active++;
    try {
      return await action();
    } finally {
      this.active--;
    }
  }

  async session(req: Request) {
    const raw = req.headers.cookie
      ?.split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
    if (!raw) throw new UnauthorizedException();
    const secret = this.secret;
    const token = await jwtVerify(raw, secret, {
      issuer,
      audience,
      algorithms: ["HS256"],
      requiredClaims: ["sub", "jti", "exp"],
    }).catch(() => null);
    if (!token?.payload.jti || !token.payload.sub)
      throw new UnauthorizedException();
    const session = await this.db.session.findFirst({
      where: {
        id: token.payload.jti,
        recruiterId: token.payload.sub,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, recruiter: { select: profile } },
    });
    if (!session) throw new UnauthorizedException();
    return session;
  }
}

// Check the session before buffering multipart data in memory.
@Injectable()
class UploadGuard {
  constructor(private readonly accounts: Accounts) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<Request>();
    if (
      req.headers.origin !==
      (process.env.FRONTEND_ORIGIN || "http://localhost:3000")
    ) {
      throw new ForbiddenException();
    }
    await this.accounts.session(req);
    return true;
  }
}

@Controller("auth")
class AccountsController {
  constructor(private readonly accounts: Accounts) {}
  private check(req: Request) {
    const type = /\/workspace\/[^/]+\/(resume|photo)\/?$/.test(req.path)
      ? "multipart/form-data"
      : "application/json";
    if (
      req.headers.origin !==
        (process.env.FRONTEND_ORIGIN || "http://localhost:3000") ||
      !req.is(type)
    )
      throw new ForbiddenException();
  }

  @Post("register")
  @Header("Cache-Control", "no-store")
  async register(@Req() req: Request, @Body() body: unknown) {
    this.check(req);
    const parsed = registration.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException(
        "Verify name, email and password length (15-128).",
      );
    const { name, email, password } = parsed.data;
    return this.accounts.limited(req, async () => {
      const salt = randomBytes(16);
      const hash = await derive(password, salt);
      const passwordHash = [
        "s1",
        salt.toString("hex"),
        hash.toString("hex"),
      ].join(":");
      try {
        return await this.accounts.db.recruiter.create({
          data: { email, name, passwordHash },
          select: profile,
        });
      } catch (error) {
        if ((error as { code?: string }).code === "P2002")
          throw new ConflictException(
            "Registration unavailable for this address",
          );
        throw new ServiceUnavailableException();
      }
    });
  }

  @Post("login")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async login(
    @Req() req: Request,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.check(req);
    const parsed = credentials.extend({ otp: otpSchema }).safeParse(body);
    if (!parsed.success) throw new UnauthorizedException();
    const { email, password } = parsed.data;
    return this.accounts.limited(req, async () => {
      const secret = this.accounts.secret;
      const db = this.accounts.db;
      const user = await db.recruiter.findUnique({ where: { email } });
      await checkPassword(password, user?.passwordHash);
      if (!user) throw new UnauthorizedException();
      const step = user.factor
        ? verifyCode(user.factor, parsed.data.otp, user.lastStep)
        : null;
      const session = await db.$transaction(async (tx) => {
        const lock = await tx.recruiter.updateMany({
          where: {
            id: user.id,
            passwordHash: user.passwordHash,
            factor: user.factor,
            lastStep: user.lastStep,
          },
          data: { lastStep: step },
        });
        if (!lock.count) throw new UnauthorizedException();
        await tx.session.deleteMany({
          where: { recruiterId: user.id, expiresAt: { lte: new Date() } },
        });
        await tx.auditEvent.create({
          data: { ownerId: user.id, actorId: user.id, action: "Sign in" },
        });
        return tx.session.create({
          data: {
            recruiterId: user.id,
            expiresAt: new Date(Date.now() + ttl * 1000),
          },
        });
      });
      const jwt = await new SignJWT({})
        .setProtectedHeader({ alg: "HS256" })
        .setIssuer(issuer)
        .setAudience(audience)
        .setSubject(user.id)
        .setJti(session.id)
        .setIssuedAt()
        .setExpirationTime("1h")
        .sign(secret);
      res.cookie(cookie, jwt, { ...options, maxAge: ttl * 1000 });
      return { id: user.id, name: user.name, email: user.email };
    });
  }

  @Get("team")
  @Header("Cache-Control", "no-store")
  async team(@Req() req: Request) {
    const {
      recruiter: { id },
    } = await this.accounts.session(req);
    const db = this.accounts.db;
    const own = await db.recruiter.findUniqueOrThrow({
      where: { id },
      select: {
        factor: true,
        owned: { select: { role: true, member: { select: profile } } },
        joined: { select: { role: true, owner: { select: profile } } },
        activity: {
          orderBy: { createdAt: "desc" },
          take: 50,
          select: {
            actorId: true,
            action: true,
            createdAt: true,
            target: true,
            id: true,
          },
        },
      },
    });
    return { ...own, factor: Boolean(own.factor), id };
  }

  @Post("member")
  @HttpCode(200)
  async member(@Req() req: Request, @Body() body: unknown) {
    this.check(req);
    const ownerId = (await this.accounts.session(req)).recruiter.id;
    const input = z
      .object({
        memberId: z.uuid(),
        role: z.enum(["Recruiter", "HiringManager", "Remove"]),
      })
      .strict()
      .safeParse(body);
    if (!input.success || input.data.memberId === ownerId)
      throw new BadRequestException();
    const { memberId, role } = input.data;
    await this.accounts.db.$transaction(async (tx) => {
      if (
        !(await tx.recruiter.findUnique({
          where: { id: memberId },
          select: { id: true },
        }))
      )
        throw new NotFoundException();
      const key = { ownerId, memberId };
      if (role === "Remove") await tx.membership.deleteMany({ where: key });
      else
        await tx.membership.upsert({
          where: { ownerId_memberId: key },
          create: { ...key, role },
          update: { role },
        });
      await tx.auditEvent.create({
        data: {
          ownerId,
          actorId: ownerId,
          action: "Access: " + role,
          target: memberId,
        },
      });
    });
    return { ok: true };
  }

  @Get("shared/:owner")
  @Header("Cache-Control", "no-store")
  async shared(@Req() req: Request, @Param("owner") ownerId: string) {
    const memberId = (await this.accounts.session(req)).recruiter.id;
    if (!z.uuid().safeParse(ownerId).success) throw new BadRequestException();
    const access = await this.accounts.db.membership.findUnique({
      where: { ownerId_memberId: { ownerId, memberId } },
      select: {
        role: true,
        owner: {
          select: {
            revision: true,
            jobs: {
              select: {
                title: true,
                candidates: {
                  select: { id: true, name: true, stage: true },
                  orderBy: { name: "asc" },
                },
              },
            },
          },
        },
      },
    });
    if (!access) throw new ForbiddenException();
    return access;
  }

  @Post("shared/:owner")
  @HttpCode(200)
  async stage(
    @Req() req: Request,
    @Param("owner") ownerId: string,
    @Body() body: unknown,
  ) {
    this.check(req);
    const memberId = (await this.accounts.session(req)).recruiter.id;
    const input = z
      .object({
        id: z.uuid(),
        revision: z.number().int().nonnegative(),
        stage: stageSchema,
      })
      .strict()
      .safeParse(body);
    if (!input.success || !z.uuid().safeParse(ownerId).success)
      throw new BadRequestException();
    const { id, stage, revision } = input.data;
    return this.accounts.db.$transaction(
      async (tx) => {
        const access = await tx.membership.findUnique({
          where: { ownerId_memberId: { ownerId, memberId } },
        });
        if (access?.role !== "Recruiter") throw new ForbiddenException();
        const lock = await tx.recruiter.updateMany({
          where: { id: ownerId, revision },
          data: { revision: { increment: 1 } },
        });
        if (!lock.count) throw new ConflictException();
        const updated = await tx.candidate.updateMany({
          where: { id, recruiterId: ownerId },
          data: { stage },
        });
        if (!updated.count) throw new NotFoundException();
        await tx.candidateEvent.create({ data: { candidateId: id, stage } });
        await tx.auditEvent.create({
          data: {
            ownerId,
            actorId: memberId,
            action: "Stage: " + stage,
            target: id,
          },
        });
        return { revision: revision + 1 };
      },
      { isolationLevel: "Serializable" },
    );
  }
  @Post("security")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async security(@Req() req: Request, @Body() body: unknown) {
    this.check(req);
    const input = z
      .object({
        action: z.enum(["setup", "enable", "recovery", "disable"]),
        password: credentials.shape.password,
        otp: otpSchema,
      })
      .strict()
      .safeParse(body);
    if (!input.success) throw new BadRequestException();
    const { action, password, otp } = input.data;
    const {
      id: sessionId,
      recruiter: { id },
    } = await this.accounts.session(req);
    return this.accounts.limited(req, async () => {
      const db = this.accounts.db;
      const user = await db.recruiter.findUniqueOrThrow({ where: { id } });
      await checkPassword(password, user.passwordHash);
      return db.$transaction(async (tx) => {
        const session = await tx.session.findUnique({
          where: { id: sessionId },
        });
        if (!session) throw new UnauthorizedException();
        if (action === "setup") {
          if (user.factor) throw new ConflictException();
          const pendingFactor = generateSecret();
          await tx.session.update({
            where: { id: sessionId },
            data: { pendingFactor },
          });
          return { secret: pendingFactor };
        }
        if (action === "disable" && !user.factor) throw new ConflictException();
        if (action === "enable" && (!session.pendingFactor || user.factor))
          throw new ConflictException();
        const factor =
          action === "enable" ? session.pendingFactor : user.factor;
        const step = factor ? verifyCode(factor, otp, user.lastStep) : null;
        const key =
          action === "recovery" ? randomBytes(32).toString("hex") : undefined;
        const result = await tx.recruiter.updateMany({
          where: {
            id,
            passwordHash: user.passwordHash,
            factor: user.factor,
            lastStep: user.lastStep,
          },
          data: {
            factor: action === "disable" ? null : factor,
            lastStep: action === "disable" ? null : step,
            recoveryHash: key ? digest(key) : undefined,
          },
        });
        if (!result.count) throw new ConflictException();
        await tx.session.update({
          where: { id: sessionId },
          data: { pendingFactor: null },
        });
        await tx.session.deleteMany({
          where: { recruiterId: id, id: { not: sessionId } },
        });
        await tx.auditEvent.create({
          data: { ownerId: id, actorId: id, action: "Security: " + action },
        });
        return { ok: true, key };
      });
    });
  }

  @Post("recover")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async recover(@Req() req: Request, @Body() body: unknown) {
    this.check(req);
    const parsed = credentials
      .extend({
        key: z
          .string()
          .trim()
          .regex(/^[a-f0-9]{64}$/),
        otp: otpSchema,
      })
      .safeParse(body);
    if (!parsed.success) throw new BadRequestException();
    const { email, password, key, otp } = parsed.data;
    return this.accounts.limited(req, async () => {
      const db = this.accounts.db;
      const recoveryHash = digest(key);
      const user = await db.recruiter.findFirst({
        where: { email, recoveryHash },
      });
      if (!user) throw new UnauthorizedException();
      const lastStep = user.factor
        ? verifyCode(user.factor, otp, user.lastStep)
        : null;
      const salt = randomBytes(16);
      const hash = await derive(password, salt);
      const passwordHash = [
        "s1",
        salt.toString("hex"),
        hash.toString("hex"),
      ].join(":");
      await db.$transaction(async (tx) => {
        const { count } = await tx.recruiter.updateMany({
          where: {
            id: user.id,
            recoveryHash,
            factor: user.factor,
            lastStep: user.lastStep,
          },
          data: { passwordHash, recoveryHash: null, lastStep },
        });
        if (!count) throw new UnauthorizedException();
        await tx.session.deleteMany({ where: { recruiterId: user.id } });
        await tx.auditEvent.create({
          data: {
            ownerId: user.id,
            actorId: user.id,
            action: "Password reset",
          },
        });
      });
      return { ok: true };
    });
  }

  @Get("me")
  @Header("Cache-Control", "no-store")
  async me(@Req() req: Request) {
    return (await this.accounts.session(req)).recruiter;
  }

  @Get("workspace")
  @Header("Cache-Control", "no-store")
  async workspace(@Req() req: Request) {
    const { recruiter } = await this.accounts.session(req);
    return this.accounts.db.$transaction(
      async (tx) => {
        const recruiterId = recruiter.id;
        const { revision } = await tx.recruiter.findUniqueOrThrow({
          where: { id: recruiterId },
          select: { revision: true },
        });
        const jobs = await tx.job.findMany({
          where: { recruiterId },
          select: { title: true, location: true, open: true },
          orderBy: { title: "asc" },
        });
        const people = await tx.candidate.findMany({
          where: { recruiterId },
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          select: {
            name: true,
            email: true,
            stage: true,
            phone: true,
            telegram: true,
            linkedin: true,
            skills: true,
            salary: true,
            cv: true,
            id: true,
            files: { select: { kind: true, extension: true } },
            job: { select: { title: true } },
            events: {
              orderBy: { createdAt: "desc" },
              select: { createdAt: true, stage: true, note: true },
            },
          },
        });
        const agenda = await tx.agendaEntry.findMany({
          where: { recruiterId },
          select: {
            id: true,
            kind: true,
            date: true,
            time: true,
            title: true,
            email: true,
            done: true,
          },
          orderBy: [{ date: "asc" }, { time: "asc" }, { id: "asc" }],
        });
        return {
          recruiter,
          revision,
          jobs,
          agenda: agenda.map((item) => ({ ...item, email: item.email ?? "" })),
          rows: people.map(({ job, events, ...person }) => ({
            ...person,
            role: job.title,
            events,
          })),
        };
      },
      { isolationLevel: "RepeatableRead" },
    );
  }

  private async fileKey(req: Request, candidateId: string, kind: string) {
    const { recruiter } = await this.accounts.session(req);
    if (
      !z.string().uuid().safeParse(candidateId).success ||
      !["photo", "resume"].includes(kind)
    )
      throw new BadRequestException();
    const person = await this.accounts.db.candidate.findFirst({
      where: { id: candidateId, recruiterId: recruiter.id },
      select: { id: true },
    });
    if (!person) throw new NotFoundException();
    return { candidateId, kind };
  }

  @Post("workspace/:id/:kind")
  @HttpCode(200)
  @UseGuards(UploadGuard)
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { files: 1, fields: 0, fileSize: 5 * 1024 * 1024 },
    }),
  )
  async upload(
    @Req() req: Request,
    @Param("id") id: string,
    @Param("kind") kind: string,
    @UploadedFile() file?: { buffer: Buffer; originalname: string },
  ) {
    this.check(req);
    const key = await this.fileKey(req, id, kind);
    if (!file?.buffer.length) throw new BadRequestException();
    const b = file.buffer;
    const head = b.subarray(0, 8).toString("hex");
    const name = file.originalname.toLowerCase();
    let extension = "";
    if (kind === "photo" && b.length <= 2 * 1024 * 1024) {
      if (head === "89504e470d0a1a0a" && name.endsWith(".png"))
        extension = "png";
      if (head.startsWith("ffd8ff") && /\.jpe?g$/.test(name)) extension = "jpg";
    } else if (kind === "resume") {
      if (
        head.startsWith("255044462d") &&
        name.endsWith(".pdf") &&
        b.includes("%%EOF")
      )
        extension = "pdf";
      if (
        head.startsWith("504b0304") &&
        name.endsWith(".docx") &&
        b.includes("[Content_Types].xml") &&
        b.includes("word/document.xml") &&
        !b.includes("vbaProject.bin")
      )
        extension = "docx";
    }
    if (!extension) throw new BadRequestException();
    const data = { extension, bytes: new Uint8Array(b) };
    await this.accounts.db.candidateFile.upsert({
      where: { candidateId_kind: key },
      create: { ...key, ...data },
      update: data,
      select: { kind: true },
    });
    return { kind, extension };
  }

  @Get("workspace/:id/:kind")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @Header("Content-Security-Policy", "default-src 'none'; sandbox")
  async download(
    @Req() req: Request,
    @Param("id") id: string,
    @Param("kind") kind: string,
  ) {
    const key = await this.fileKey(req, id, kind);
    const file = await this.accounts.db.candidateFile.findUnique({
      where: { candidateId_kind: key },
    });
    if (!file) throw new NotFoundException();
    const type =
      kind === "photo"
        ? file.extension === "png"
          ? "image/png"
          : "image/jpeg"
        : "application/octet-stream";
    const disposition =
      kind === "photo"
        ? "inline"
        : 'attachment; filename="resume.' + file.extension + '"';
    return new StreamableFile(Buffer.from(file.bytes), { type, disposition });
  }

  @Post("workspace")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async updateWorkspace(@Req() req: Request, @Body() body: unknown) {
    this.check(req);
    const recruiterId = (await this.accounts.session(req)).recruiter.id;
    const title = z.string().trim().min(2).max(80);
    const email = z.string().trim().email().max(254).toLowerCase();
    const person = z
      .object({
        name: title,
        email,
        role: title,
        stage: stageSchema,
        previous: email.optional(),
        note: z.string().trim().min(1).max(1500).optional(),
        phone: z
          .string()
          .trim()
          .max(30)
          .refine(
            (v) =>
              !v ||
              (/^\+?[0-9() .-]+$/.test(v) &&
                /^\d{7,15}$/.test(v.replace(/\D/g, ""))),
          )
          .optional(),
        telegram: z
          .string()
          .trim()
          .regex(/^(?:@?[a-zA-Z0-9_]{5,32})?$/)
          .optional(),
        linkedin: z
          .string()
          .trim()
          .max(240)
          .regex(/^(?:https:\/\/(?:www\.)?linkedin\.com\/in\/[\w%-]+\/?)?$/i)
          .optional(),
        salary: z.string().trim().max(40).optional(),
        skills: z.string().trim().max(250).optional(),
        cv: z
          .string()
          .trim()
          .max(400)
          .refine(
            (v) =>
              !v ||
              (z.string().url().safeParse(v).success && /^https:\/\//i.test(v)),
          )
          .optional(),
      })
      .strict();
    const job = z
      .object({
        title,
        location: z.string().trim().min(2).max(70),
        open: z.boolean(),
      })
      .strict();
    const parsed = z
      .object({
        owner: z.string().uuid(),
        revision: z.number().int().nonnegative(),
        jobs: z.array(job).max(200),
        rows: z.array(person).max(200),
        agenda: z.array(agendaChange).max(50).optional(),
        remove: email.optional(),
      })
      .strict()
      .safeParse(body);
    if (!parsed.success) throw new BadRequestException();
    const change = parsed.data;
    if (change.owner !== recruiterId) throw new ForbiddenException();
    try {
      return await this.accounts.db.$transaction(
        async (tx) => {
          const lock = await tx.recruiter.updateMany({
            where: { id: recruiterId, revision: change.revision },
            data: { revision: { increment: 1 } },
          });
          if (!lock.count) throw new ConflictException("Refresh workspace");
          for (const item of change.jobs) {
            const key = item.title.toLowerCase();
            await tx.job.upsert({
              where: { recruiterId_key: { recruiterId, key } },
              create: { ...item, key, recruiterId },
              update: { location: item.location, open: item.open },
            });
          }
          for (const row of change.rows) {
            const jobKey = row.role.toLowerCase();
            const position = await tx.job.findUnique({
              where: { recruiterId_key: { recruiterId, key: jobKey } },
            });
            const old = row.previous
              ? await tx.candidate.findUnique({
                  where: {
                    recruiterId_email: { recruiterId, email: row.previous },
                  },
                })
              : null;
            if (row.previous && !old) throw new ConflictException();
            if (!position || (!position.open && old?.jobKey !== jobKey))
              throw new BadRequestException("Closed or missing job");
            const data = {
              name: row.name,
              email: row.email,
              stage: row.stage,
              jobKey,
              phone: row.phone,
              telegram: row.telegram,
              linkedin: row.linkedin,
              skills: row.skills,
              salary: row.salary,
              cv: row.cv,
            };
            const saved = old
              ? await tx.candidate.update({
                  where: { id: old.id, recruiterId },
                  data,
                })
              : await tx.candidate.create({ data: { ...data, recruiterId } });
            const stage = old?.stage === row.stage ? null : row.stage;
            if (stage || row.note)
              await tx.candidateEvent.create({
                data: { candidateId: saved.id, stage, note: row.note ?? null },
              });
          }
          if (change.remove) {
            const where = { recruiterId, email: change.remove };
            await tx.agendaEntry.updateMany({
              where: { ...where, kind: "Interview" },
              data: { done: true },
            });
            await tx.agendaEntry.updateMany({ where, data: { email: null } });
            const deleted = await tx.candidate.deleteMany({
              where: { recruiterId, email: change.remove },
            });
            if (!deleted.count) throw new ConflictException();
          }
          if (change.agenda) await saveAgenda(tx, recruiterId, change.agenda);
          const events = [
            ...change.jobs.map(() => "Job saved"),
            ...change.rows.map((row) =>
              row.previous ? "Candidate updated" : "Candidate added",
            ),
            ...(change.remove ? ["Candidate removed"] : []),
            ...(change.agenda ?? []).map((item) => item.kind + " saved"),
          ];
          if (events.length)
            await tx.auditEvent.createMany({
              data: events.map((action) => ({
                ownerId: recruiterId,
                actorId: recruiterId,
                action,
              })),
            });
          return { revision: change.revision + 1 };
        },
        { timeout: 30000 },
      );
    } catch (error) {
      if ((error as { code?: string }).code === "P2002")
        throw new ConflictException("Duplicate email or interview time");
      throw error;
    }
  }

  @Post("logout")
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.check(req);
    try {
      const session = await this.accounts.session(req);
      await this.accounts.db.session.deleteMany({ where: { id: session.id } });
    } catch (error) {
      if (!(error instanceof UnauthorizedException)) throw error;
    }
    res.clearCookie(cookie, options);
  }
}

@Module({
  controllers: [AccountsController],
  providers: [Accounts, UploadGuard],
})
export class AccountsModule {}
