import { Router } from 'express';
import {
  registrar,
  autenticar,
  perfil,
  uploadFotoPerfil
} from './auth.controller.js';
import { verificarJWT } from '../../middlewares/authMiddleware.js';
import upload from '../shared/upload.middleware.js';

const roteador = Router();

roteador.post('/register', registrar);
roteador.post('/login', autenticar);

// Dados do usuário autenticado (inclui profileImage)
roteador.get('/me', verificarJWT, perfil);

// Upload da foto de perfil: JWT -> Multer (campo "image") -> controller
roteador.post(
  '/me/image',
  verificarJWT,
  upload.single('image'),
  uploadFotoPerfil
);

export default roteador;