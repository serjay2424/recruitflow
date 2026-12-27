import 'dotenv/config';
import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException,
  Get, Header, HttpCode, HttpException, Injectable, Module, Post, Req, Res,
  ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { Param, UploadedFile, UseInterceptors, NotFoundException, StreamableFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

const credentials = z.object({
  email: z.string().trim().max(254).email().toLowerCase(),
  password: z.string().min(15).max(128),
}).strict();
const registration = credentials.extend({name:z.string().trim().min(2).max(80)});
const profile = {id:true, name:true, email:true} as const;
const issuer = 'recruitflow-api';
const audience = 'recruitflow-web';
const cookie = 'rf_session';
const ttl = 60 * 60;
const options = {httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:'strict', path:'/api/auth'} as const;

function derive(password:string, salt:Buffer):Promise<Buffer> {
  return new Promise((resolve,reject)=>{
    scrypt(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024},(error,key)=>{
      if(error) reject(error); else resolve(key);
    });
  });
}

@Injectable()
class Accounts implements OnModuleDestroy {
  private connection?: PrismaClient;
  private attempts = new Map<string,{until:number;count:number}>();
  private active = 0;

  get db() {
    const connectionString=process.env.DATABASE_URL;
    if(!connectionString) throw new ServiceUnavailableException('Database not configured');
    return this.connection ??= new PrismaClient({adapter:new PrismaPg({connectionString,connectionTimeoutMillis:4000})});
  }
  get secret(){
    const secret=process.env.JWT_SECRET;
    if(!secret || secret.length<32)throw new ServiceUnavailableException('Session signing not configured');
    return new TextEncoder().encode(secret);
  }
  async onModuleDestroy(){await this.connection?.$disconnect()}

  async limited<T>(req:Request, action:()=>Promise<T>):Promise<T>{
    const ip=req.ip??'local';
    const now=Date.now();
    for(const [id,limit] of this.attempts)if(limit.until<=now)this.attempts.delete(id);
    const item=this.attempts.get(ip)??{count:0,until:now+60000};
    if(++item.count>12 || this.active>=4)throw new HttpException('Try again later',429);
    this.attempts.set(ip,item);
    this.active++;
    try{return await action()}finally{this.active--}
  }

  async session(req:Request){
    const raw=req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1);
    if(!raw)throw new UnauthorizedException();
    const secret=this.secret;
    const token=await jwtVerify(raw,secret,{issuer,audience,algorithms:['HS256'],requiredClaims:['sub','jti','exp']}).catch(()=>null);
    if(!token?.payload.jti || !token.payload.sub)throw new UnauthorizedException();
    const session=await this.db.session.findFirst({
      where:{id:token.payload.jti,recruiterId:token.payload.sub,expiresAt:{gt:new Date()}},
      select:{id:true,recruiter:{select:profile}},
    });
    if(!session)throw new UnauthorizedException();
    return session;
  }
}

@Controller('auth')
class AccountsController {
  constructor(private readonly accounts:Accounts){}
  private check(req:Request){
    const type=/\/workspace\/[^/]+\/(resume|photo)\/?$/.test(req.path)?'multipart/form-data':'application/json';
    if(req.headers.origin!==(process.env.FRONTEND_ORIGIN||'http://localhost:3000') || !req.is(type))throw new ForbiddenException();
  }

  @Post('register')
  @Header('Cache-Control','no-store')
  async register(@Req() req:Request,@Body() body:unknown){
    this.check(req);
    const parsed=registration.safeParse(body);
    if(!parsed.success)throw new BadRequestException('Verify name, email and password length (15-128).');
    const {name,email,password}=parsed.data;
    return this.accounts.limited(req,async()=>{
      const salt=randomBytes(16);
      const hash=await derive(password,salt);
      const passwordHash=['s1',salt.toString('hex'),hash.toString('hex')].join(':');
      try{return await this.accounts.db.recruiter.create({data:{email,name,passwordHash},select:profile})}
      catch(error){
        if((error as {code?:string}).code==='P2002')throw new ConflictException('Registration unavailable for this address');
        throw new ServiceUnavailableException();
      }
    });
  }

  @Post('login') @HttpCode(200)
  @Header('Cache-Control','no-store')
  async login(@Req() req:Request,@Body() body:unknown,@Res({passthrough:true}) res:Response){
    this.check(req);
    const parsed=credentials.safeParse(body);
    if(!parsed.success)throw new UnauthorizedException();
    const {email,password}=parsed.data;
    return this.accounts.limited(req,async()=>{
      const secret=this.accounts.secret;
      const db=this.accounts.db;
      const user=await db.recruiter.findUnique({where:{email}});
      const [,salt,stored]=user?.passwordHash.split(':')??['','',''];
      const hash=await derive(password,salt?Buffer.from(salt,'hex'):randomBytes(16));
      const expected=Buffer.from(stored,'hex');
      if(!user || hash.length!==expected.length || !timingSafeEqual(hash,expected))throw new UnauthorizedException();
      await db.session.deleteMany({where:{recruiterId:user.id,expiresAt:{lte:new Date()}}});
      const session=await db.session.create({data:{recruiterId:user.id,expiresAt:new Date(Date.now()+ttl*1000)}});
      const jwt=await new SignJWT({}).setProtectedHeader({alg:'HS256'}).setIssuer(issuer).setAudience(audience)
        .setSubject(user.id).setJti(session.id).setIssuedAt().setExpirationTime('1h').sign(secret);
      res.cookie(cookie,jwt,{...options,maxAge:ttl*1000});
      return {id:user.id,name:user.name,email:user.email};
    });
  }

  @Get('me') @Header('Cache-Control','no-store')
  async me(@Req() req:Request){return (await this.accounts.session(req)).recruiter}

  @Get('workspace') @Header('Cache-Control','no-store')
  async workspace(@Req() req:Request){
    const {recruiter}=await this.accounts.session(req);
    return this.accounts.db.$transaction(async tx=>{
      const recruiterId=recruiter.id;
      const {revision}=await tx.recruiter.findUniqueOrThrow({where:{id:recruiterId},select:{revision:true}});
      const jobs=await tx.job.findMany({where:{recruiterId},select:{title:true,location:true,open:true},orderBy:{title:'asc'}});
      const people=await tx.candidate.findMany({where:{recruiterId},orderBy:[{createdAt:'desc'},{id:'asc'}],
        select:{name:true,email:true,stage:true,phone:true,telegram:true,linkedin:true,skills:true,salary:true,cv:true,
          id:true,files:{select:{kind:true,extension:true}},
          job:{select:{title:true}},events:{orderBy:{createdAt:'desc'},select:{createdAt:true,stage:true,note:true}}}});
      return {recruiter,revision,jobs,rows:people.map(({job,events,...person})=>({...person,role:job.title,events}))};
    },{isolationLevel:'RepeatableRead'});
  }

  private async fileKey(req:Request,candidateId:string,kind:string){
    const {recruiter}=await this.accounts.session(req);
    if(!z.string().uuid().safeParse(candidateId).success || !['photo','resume'].includes(kind)) throw new BadRequestException();
    const person=await this.accounts.db.candidate.findFirst({where:{id:candidateId,recruiterId:recruiter.id},select:{id:true}});
    if(!person) throw new NotFoundException();
    return {candidateId,kind};
  }

  @Post('workspace/:id/:kind') @HttpCode(200)
  @UseInterceptors(FileInterceptor('file',{limits:{files:1,fields:0,fileSize:5*1024*1024}}))
  async upload(@Req() req:Request,@Param('id') id:string,@Param('kind') kind:string,
    @UploadedFile() file?:{buffer:Buffer;originalname:string}){
    this.check(req);
    const key=await this.fileKey(req,id,kind);
    if(!file?.buffer.length) throw new BadRequestException();
    const b=file.buffer;
    const head=b.subarray(0,8).toString('hex');
    const name=file.originalname.toLowerCase();
    let extension='';
    if(kind==='photo' && b.length<=2*1024*1024){
      if(head==='89504e470d0a1a0a' && name.endsWith('.png')) extension='png';
      if(head.startsWith('ffd8ff') && /\.jpe?g$/.test(name)) extension='jpg';
    }else if(kind==='resume'){
      if(head.startsWith('255044462d') && name.endsWith('.pdf') && b.includes('%%EOF')) extension='pdf';
      if(head.startsWith('504b0304') && name.endsWith('.docx') && b.includes('[Content_Types].xml') &&
        b.includes('word/document.xml') && !b.includes('vbaProject.bin')) extension='docx';
    }
    if(!extension) throw new BadRequestException();
    const data={extension,bytes:new Uint8Array(b)};
    await this.accounts.db.candidateFile.upsert({where:{candidateId_kind:key},create:{...key,...data},update:data,select:{kind:true}});
    return {kind,extension};
  }

  @Get('workspace/:id/:kind') @Header('Cache-Control','private, no-store')
  @Header('X-Content-Type-Options','nosniff') @Header('Content-Security-Policy',"default-src 'none'; sandbox")
  async download(@Req() req:Request,@Param('id') id:string,@Param('kind') kind:string){
    const key=await this.fileKey(req,id,kind);
    const file=await this.accounts.db.candidateFile.findUnique({where:{candidateId_kind:key}});
    if(!file) throw new NotFoundException();
    const type=kind==='photo'?(file.extension==='png'?'image/png':'image/jpeg'):'application/octet-stream';
    const disposition=kind==='photo'?'inline':'attachment; filename="resume.'+file.extension+'"';
    return new StreamableFile(Buffer.from(file.bytes),{type,disposition});
  }


  @Post('workspace') @HttpCode(200) @Header('Cache-Control','no-store')
  async updateWorkspace(@Req() req:Request,@Body() body:unknown){
    this.check(req);
    const recruiterId=(await this.accounts.session(req)).recruiter.id;
    const title=z.string().trim().min(2).max(80);
    const email=z.string().trim().email().max(254).toLowerCase();
    const person=z.object({
      name:title,email,role:title,stage:z.enum(['Applied','Screening','Interview','Offer','Hired','Rejected']),
      previous:email.optional(),note:z.string().trim().min(1).max(1500).optional(),
      phone: z.string().trim().max(30).refine(v=>!v || (/^\+?[0-9() .-]+$/.test(v) && /^\d{7,15}$/.test(v.replace(/\D/g,'')))).optional(),
      telegram: z.string().trim().regex(/^(?:@?[a-zA-Z0-9_]{5,32})?$/).optional(),
      linkedin: z.string().trim().max(240).regex(/^(?:https:\/\/(?:www\.)?linkedin\.com\/in\/[\w%-]+\/?)?$/i).optional(),
      salary: z.string().trim().max(40).optional(),
      skills: z.string().trim().max(250).optional(),
      cv: z.string().trim().max(400).refine(v=>!v || (z.string().url().safeParse(v).success && /^https:\/\//i.test(v))).optional(),
    }).strict();
    const job=z.object({title,location:z.string().trim().min(2).max(70),open:z.boolean()}).strict();
    const parsed=z.object({owner:z.string().uuid(),revision:z.number().int().nonnegative(),jobs:z.array(job).max(200),rows:z.array(person).max(200),remove:email.optional()}).strict().safeParse(body);
    if(!parsed.success)throw new BadRequestException();
    const change=parsed.data;
    if(change.owner!==recruiterId)throw new ForbiddenException();
    try {
      return await this.accounts.db.$transaction(async tx=>{
        const lock=await tx.recruiter.updateMany({where:{id:recruiterId,revision:change.revision},data:{revision:{increment:1}}});
        if(!lock.count)throw new ConflictException('Refresh workspace');
        for(const item of change.jobs){
          const key=item.title.toLowerCase();
          await tx.job.upsert({where:{recruiterId_key:{recruiterId,key}},create:{...item,key,recruiterId},update:{location:item.location,open:item.open}});
        }
        for(const row of change.rows){
          const jobKey=row.role.toLowerCase();
          const position=await tx.job.findUnique({where:{recruiterId_key:{recruiterId,key:jobKey}}});
          const old=row.previous?await tx.candidate.findUnique({where:{recruiterId_email:{recruiterId,email:row.previous}}}):null;
          if(row.previous&&!old)throw new ConflictException();
          if(!position||(!position.open&&old?.jobKey!==jobKey))throw new BadRequestException('Closed or missing job');
          const data={name:row.name,email:row.email,stage:row.stage,jobKey,
            phone:row.phone, telegram:row.telegram, linkedin:row.linkedin, skills:row.skills, salary:row.salary, cv:row.cv
          };
          const saved=old?await tx.candidate.update({where:{id:old.id,recruiterId},data}):await tx.candidate.create({data:{...data,recruiterId}});
          const stage=old?.stage===row.stage?null:row.stage;
          if(stage||row.note)await tx.candidateEvent.create({data:{candidateId:saved.id,stage,note:row.note??null}});
        }
        if(change.remove){
          const deleted=await tx.candidate.deleteMany({where:{recruiterId,email:change.remove}});
          if(!deleted.count)throw new ConflictException();
        }
        return {revision:change.revision+1};
      },{timeout:30000});
    } catch(error){
      if((error as {code?:string}).code==='P2002')throw new ConflictException('Duplicate email');
      throw error;
    }
  }

  @Post('logout') @HttpCode(204)
  async logout(@Req() req:Request,@Res({passthrough:true}) res:Response){
    this.check(req);
    try{
      const session=await this.accounts.session(req);
      await this.accounts.db.session.deleteMany({where:{id:session.id}});
    }catch(error){if(!(error instanceof UnauthorizedException))throw error}
    res.clearCookie(cookie,options);
  }
}

@Module({controllers:[AccountsController],providers:[Accounts]})
export class AccountsModule {}
