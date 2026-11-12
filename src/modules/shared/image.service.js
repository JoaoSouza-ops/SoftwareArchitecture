import sharp from "sharp";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";

const UPLOADS_ROOT = path.resolve(process.cwd(), "uploads");
const PASTAS_PERMITIDAS = ["profiles", "dishes"];

/**
 * Serviço Compartilhado de Otimização de Imagens (Shared Module)
 *
 * Responsabilidade:
 * - Receber o arquivo de imagem bruto em memória (buffer).
 * - Otimizar a imagem no servidor Node.js (sem dependência de serviços externos).
 * - Redimensionar, ajustar orientação EXIF e converter para o formato WebP.
 * - Armazenar localmente em uploads/<pasta>/ (profiles ou dishes).
 *
 * @param {Buffer} buffer - imagem bruta em memória
 * @param {"profiles"|"dishes"} [pasta="dishes"] - subpasta de destino dentro de uploads/
 * @returns {Promise<string>} caminho relativo salvo no banco (ex.: /uploads/dishes/uuid.webp)
 */
export async function optimizeImage(buffer, pasta = "dishes") {
  // Evita gravar em pastas arbitrárias
  if (!PASTAS_PERMITIDAS.includes(pasta)) {
    throw new Error("Pasta de destino inválida");
  }

  // 1. Gera um UUID único para evitar sobrescrever imagens
  const nomeArquivo = `${crypto.randomUUID()}.webp`;

  // 2. Resolve a pasta de destino e cria se ainda não existir
  const destino = path.join(UPLOADS_ROOT, pasta);
  await fs.mkdir(destino, { recursive: true });

  const caminhoArquivo = path.join(destino, nomeArquivo);

  // 3. Pipeline Sharp com tratamento de falha e limpeza de arquivo parcial:
  // - rotate(): corrige orientação com base nos metadados EXIF
  // - resize(): largura máxima de 800px, sem ampliar imagens menores
  // - webp({ quality: 80 }): converte para WebP
  try {
    await sharp(buffer)
      .rotate()
      .resize({
        width: 800,
        withoutEnlargement: true,
      })
      .webp({
        quality: 80,
      })
      .toFile(caminhoArquivo);
  } catch (error) {
    await fs.unlink(caminhoArquivo).catch(() => {});
    const err = new Error("Falha ao processar a imagem enviada");
    err.statusCode = 400;
    err.cause = error;
    throw err;
  }

  // 4. Retorna o caminho relativo para ser salvo no banco
  return `/uploads/${pasta}/${nomeArquivo}`;
}
