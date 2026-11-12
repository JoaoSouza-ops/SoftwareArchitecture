import prisma from '../../lib/prisma.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import * as imageService from '../shared/image.service.js';

export async function registrarUsuario({ name, email, password }) {
  const hashSenha = await bcrypt.hash(password, 10);

  return prisma.user.create({
    data: { name, email, password: hashSenha },
    select: { id: true, name: true, email: true, profileImage: true }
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
    user: {
      id: usuario.id,
      name: usuario.name,
      email: usuario.email,
      profileImage: usuario.profileImage
    }
  };
}

export async function buscarPerfilUsuario(userId) {
  const idUsuario = Number(userId);

  const usuario = await prisma.user.findUnique({
    where: { id: idUsuario },
    select: {
      id: true,
      name: true,
      email: true,
      profileImage: true,
      createdAt: true
    }
  });

  if (!usuario) {
    const error = new Error('Usuário não encontrado');
    error.statusCode = 404;
    throw error;
  }

  return usuario;
}

export async function uploadProfileImage(userId, buffer) {
  const idUsuario = Number(userId);

  const usuario = await prisma.user.findUnique({
    where: { id: idUsuario }
  });

  if (!usuario) {
    const error = new Error('Usuário não encontrado');
    error.statusCode = 404;
    throw error;
  }

  const profileImage = await imageService.optimizeImage(buffer, 'profiles');

  return await prisma.user.update({
    where: { id: idUsuario },
    data: { profileImage },
    select: {
      id: true,
      name: true,
      email: true,
      profileImage: true
    }
  });
}


