// Lê a prévia pública do canal (t.me/s/radardescontos1) e grava as últimas ofertas em ultimas.json pra página mostrar.
// Roda no GitHub Actions deste repositório (público, sem segredo).
import { writeFileSync } from 'node:fs';

const html = await (await fetch('https://t.me/s/radardescontos1', { headers: { 'user-agent': 'Mozilla/5.0' } })).text();
const blocos = html.split('tgme_widget_message_wrap').slice(1);
const limpar = s => s.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const ofertas = [];
for (const b of blocos) {
  const post = b.match(/data-post="([^"]+)"/)?.[1];
  const foto = b.match(/tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'\)/)?.[1];
  const quando = b.match(/datetime="([^"]+)"/)?.[1];
  const txt = b.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)?.[1];
  if (!post || !foto || !txt) continue;
  const t = limpar(txt);
  const nome = (t.match(/🔥\s*(.+)/)?.[1] || t.split('\n')[0]).replace(/^[^\p{L}\p{N}]+/u, '').trim();
  const preco = t.match(/Por R\$ ?([\d.,]+)/)?.[1] || t.match(/R\$ ?([\d.,]+)\s+\(-?\d+%/)?.[1] || t.match(/R\$ ?([\d.,]+)/)?.[1];
  const de = t.match(/De R\$ ?([\d.,]+)/)?.[1] || t.match(/^R\$ ?([\d.,]+)\s+R\$/m)?.[1] || null;
  const desc = Number(t.match(/(\d+)% OFF/)?.[1] || t.match(/\(-(\d+)%\)/)?.[1] || 0);
  if (!nome || !preco) continue;
  ofertas.push({ post, nome, preco, de, desc, foto, quando });
}

const ultimas = ofertas.slice(-6).reverse();
writeFileSync('ultimas.json', JSON.stringify({ atualizado: new Date().toISOString(), ofertas: ultimas }, null, 1) + '\n');
console.log(`${ultimas.length} oferta(s) gravada(s)`);
