import { registrarUsuario, autenticarUsuario, buscarPerfilUsuario, uploadImagemPerfil } from './auth.service.js';

export async function registrar(requisicao, resposta) {
  const nome = requisicao.body?.name || requisicao.body?.nome;
  const email = requisicao.body?.email;
  const senha = requisicao.body?.password || requisicao.body?.senha;

  if (!nome || !email || !senha) {
    return resposta.status(400).json({
      error: 'Nome, e-mail e senha são obrigatórios',
      detalhes: 'Certifique-se de enviar name (ou nome), email e password (ou senha)'
    });
  }

  try {
    const usuario = await registrarUsuario({ name: nome, email, password: senha });
    return resposta.status(201).json(usuario);
  } catch (erro) {
    if (erro.code === 'P2002') {
      return resposta.status(409).json({ error: 'E-mail já cadastrado' });
    }
    console.error(erro);
    return resposta.status(500).json({ error: 'Erro interno do servidor' });
  }
}

export async function autenticar(requisicao, resposta) {
  const email = requisicao.body?.email;
  const senha = requisicao.body?.password || requisicao.body?.senha;

  if (!email || !senha) {
    return resposta.status(400).json({
      error: 'E-mail e senha são obrigatórios',
      detalhes: 'Certifique-se de enviar o body com email e password (ou senha)'
    });
  }

  try {
    const resultado = await autenticarUsuario({ email, password: senha });
    if (!resultado) {
      return resposta.status(401).json({ error: 'Credenciais inválidas' });
    }
    return resposta.json(resultado);
  } catch (erro) {
    console.error(erro);
    return resposta.status(500).json({ error: 'Erro interno do servidor' });
  }
}

// R20 — busca dados reais do banco (incluindo profileImage) em vez de retornar só o payload do JWT
export async function perfil(requisicao, resposta) {
  try {
    // req.usuario.id é injetado pelo verificarJWT a partir do campo "sub" do token
    const usuario = await buscarPerfilUsuario(requisicao.usuario.id);
    if (!usuario) {
      return resposta.status(404).json({ error: 'Usuário não encontrado' });
    }
    return resposta.json(usuario);
  } catch (erro) {
    console.error(erro);
    return resposta.status(500).json({ error: 'Erro interno do servidor' });
  }
}

// R5/R8 — recebe o upload de imagem e usa o id do token (nunca req.params ou req.body)
export async function uploadFotoPerfil(requisicao, resposta) {
  try {
    if (!requisicao.file) {
      return resposta.status(400).json({ error: 'Nenhuma imagem enviada' });
    }

    // R8 — ID extraído exclusivamente do token JWT via req.usuario (nunca de params/body)
    const usuario = await uploadImagemPerfil(
      requisicao.usuario.id,
      requisicao.file.buffer
    );

    return resposta.json(usuario);
  } catch (erro) {
    console.error(erro);
    return resposta.status(erro.statusCode || 500).json({
      error: erro.message || 'Erro ao processar imagem de perfil'
    });
  }
}
