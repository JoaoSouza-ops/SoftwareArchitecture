import prisma from '../../lib/prisma.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import * as imageService from '../shared/image.service.js';

export async function registrarUsuario({ name, email, password }) {
  const hashSenha = await bcrypt.hash(password, 10);

  return prisma.user.create({
    data: { name, email, password: hashSenha },
    select: { id: true, name: true, email: true }
  });
}

export async function autenticarUsuario({ email, password }) {
  const usuario = await prisma.user.findUnique({ where: { email } });
  if (!usuario) return null;

  const senhaConfere = await bcrypt.compare(password, usuario.password);
  if (!senhaConfere) return null;

  const token = jwt.sign(
    { sub: usuario.id, email: usuario.email },
    process.env.JWT_SECRET,
    { expiresIn: '1d' }
  );

  return {
    token,
    user: { id: usuario.id, name: usuario.name, email: usuario.email }
  };
}

// R20 — retorna dados completos do usuário autenticado, incluindo profileImage
export async function buscarPerfilUsuario(userId) {
  return prisma.user.findUnique({
    where: { id: Number(userId) },
    select: { id: true, name: true, email: true, profileImage: true, createdAt: true }
  });
}

// R13/R17 — processa a imagem via serviço compartilhado e persiste o caminho no User
export async function uploadImagemPerfil(userId, buffer) {
  const imageUrl = await imageService.optimizeImage(buffer, 'profiles');

  return prisma.user.update({
    where: { id: Number(userId) },
    data: { profileImage: imageUrl },
    select: { id: true, name: true, email: true, profileImage: true }
  });
}
