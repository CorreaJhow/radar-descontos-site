// Exporta as ofertas já postadas no canal pra outros sistemas lerem (ex.: o Muse).
//   ofertas-hoje.json    só as de hoje (Brasília)
//   ofertas-14-dias.json histórico, pra não repetir produto
// Lê só a prévia pública do canal: não usa nem conhece nenhum segredo. Refaz tudo a cada execução,
// porque os links de foto do Telegram podem vencer.
import { writeFileSync } from 'node:fs';

const CANAL = 'radardescontos1', DIAS = 14;
const limite = Date.now() - DIAS * 86400000;

// o post não traz a categoria; cada frase de chamada do bot (CHAMADAS no radar.mjs) pertence a uma só
const CATEGORIA = {
  'Aquele detalhe que muda a cara da casa.': 'casa', 'Muita gente já comprou e aprovou.': 'casa',
  'Facilita a cozinha do dia a dia.': 'cozinha', 'Menos tempo na cozinha, mais tempo pra você.': 'cozinha',
  'Adeus bagunça: tudo no lugar.': 'organizacao', 'Mais espaço, menos bagunça.': 'organizacao',
  'A faxina fica bem mais rápida.': 'limpeza', 'Limpa mais com menos esforço.': 'limpeza',
  'Tecnologia boa sem pagar caro.': 'eletronicos', 'Funciona bem e cabe no bolso.': 'eletronicos',
  'Cuidado de salão sem sair de casa.': 'beleza', 'Autocuidado com preço baixo.': 'beleza',
  'Presente certo sem gastar muito.': 'natal', 'Garanta antes do Natal.': 'natal',
};

const limpar = s => s.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const num = s => s ? Number(s.replace(/\./g, '').replace(',', '.')) : null;
const brasilia = ms => new Date(ms - 3 * 3600000).toISOString().slice(0, 19) + '-03:00';

function ler(bloco) {
  const id = bloco.match(/data-post="[^"]+\/(\d+)"/)?.[1];
  const quando = Date.parse(bloco.match(/<time[^>]*datetime="([^"]+)"/)?.[1]);
  const html = bloco.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)?.[1];
  if (!id || !quando || !html) return { id };
  const t = limpar(html);
  const oferta = {
    id,
    postado_em: brasilia(quando),
    loja: 'shopee',
    produto: t.match(/🔥\s*(.+)/)?.[1].trim(),
    preco_de: num(t.match(/De R\$ ?([\d.,]+)/)?.[1]),
    preco_por: num(t.match(/Por R\$ ?([\d.,]+)/)?.[1]),
    desconto_pct: Number(t.match(/(\d+)% OFF/)?.[1]) || null,
    nota: num(t.match(/⭐\s*([\d,]+)/)?.[1]),
    vendidos: num(t.match(/·\s*([\d.]+) vendidos/)?.[1]),
    categoria: Object.entries(CATEGORIA).find(([frase]) => t.includes(frase))?.[1] ?? null,
    foto_url: bloco.match(/photo_wrap[^>]*background-image:url\('([^']+)'\)/)?.[1] ?? null,
    link_afiliado: t.match(/https:\/\/s\.shopee\.com\.br\/\w+/)?.[0],
    telegram_post: `https://t.me/${CANAL}/${id}`,
  };
  return { id, quando, oferta: oferta.produto && oferta.preco_por && oferta.link_afiliado ? oferta : null };
}

const achadas = new Map();
let antes = '', ignorados = 0;
for (let pagina = 0; pagina < 60; pagina++) {
  const r = await fetch(`https://t.me/s/${CANAL}${antes && `?before=${antes}`}`, { headers: { 'user-agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error(`Telegram respondeu ${r.status}`); // não grava arquivo pela metade
  const posts = (await r.text()).split('tgme_widget_message_wrap').slice(1).map(ler).filter(p => p.id);
  if (!posts.length) break;
  for (const p of posts) if (p.oferta) { if (p.quando >= limite) achadas.set(p.id, p.oferta); } else ignorados++;
  const menor = Math.min(...posts.map(p => Number(p.id)));
  if (menor <= 1 || String(menor) === antes || posts.some(p => p.quando < limite)) break;
  antes = String(menor);
}

const historico = [...achadas.values()].sort((a, b) => b.id - a.id); // mais nova primeiro
if (!historico.length) throw new Error('nenhuma oferta lida: o formato do post ou da página do Telegram mudou?');
const dia = brasilia(Date.now()).slice(0, 10);
const hoje = historico.filter(o => o.postado_em.startsWith(dia));
const gravar = (arq, dados) => writeFileSync(arq, JSON.stringify(dados, null, 2) + '\n');
gravar('ofertas-hoje.json', hoje);
gravar('ofertas-14-dias.json', historico);
console.log(`${hoje.length} de hoje, ${historico.length} em ${DIAS} dias, ${ignorados} post(s) sem oferta`);
