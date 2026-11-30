import { Module } from '@nestjs/common';
import { DatabaseService } from '../config/database.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
@Module({ controllers: [AuthController], providers: [AuthService, DatabaseService] })
export class AuthModule {}
