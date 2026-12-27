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
    if(req.headers.origin!==(process.env.FRONTEND_ORIGIN||'http://localhost:3000') || !req.is('application/json'))throw new ForbiddenException();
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
