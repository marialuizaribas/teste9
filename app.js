// ============================================================
//  app.js
// ============================================================

const USUARIOS = [
  { email: "demo@prfv.com",  senha: "123456", nome: "Usuário Demo" },
  { email: "admin@prfv.com", senha: "admin",  nome: "Administrador" },
];

function fazerLogin() {
  const email = id("login-email").value.trim();
  const senha = id("login-senha").value;
  if (!email || !senha) { mostrarErro("Preencha e-mail e senha."); return; }
  const u = USUARIOS.find(u => u.email === email && u.senha === senha);
  if (u) {
    id("login-erro").style.display = "none";
    id("nome-usuario").textContent = u.nome;
    id("tela-login").style.display = "none";
    id("tela-app").style.display   = "block";
  } else { mostrarErro("E-mail ou senha incorretos."); }
}
function criarConta() { alert("Disponível na versão com Supabase.\n\nUse: demo@prfv.com / 123456"); }
function sair() {
  id("tela-app").style.display   = "none";
  id("tela-login").style.display = "flex";
  id("login-email").value = "";
  id("login-senha").value = "";
}
function mostrarErro(msg) {
  const el = id("login-erro");
  el.textContent = msg; el.style.display = "block";
}
document.addEventListener("DOMContentLoaded", () => {
  id("login-senha").addEventListener("keydown", e => { if (e.key==="Enter") fazerLogin(); });
});

// ============================================================
//  DADOS
// ============================================================
function lerDados() {
  return {
    altura:        n("altura",        10.5),
    L_emp:         n("L_emp",         1.75),
    D_base:        n("D_base",        325),
    D_topo:        n("D_topo",        170),
    F_nom:         n("F_nom",         1200),
    CS_min:        n("CS_min",        2.0),
    flecha_max:    n("flecha_max",    10),
    angulo:        n("angulo",        15),
    n_fios:        n("n_fios",        50),
    largura_pente: n("largura_pente", 150),
    tex:           n("tex",           2200),
    pct_fibra:     n("pct_fibra",     70),
    pct_resina:    n("pct_resina",    30),
    Ef:            n("Ef",            81400),
    nuf:           n("nuf",           0.2),
    df:            n("df",            2.68),
    Em:            n("Em",            3275),
    num:           n("num",           0.3),
    dm:            n("dm",            1.1),
    sig_t:         n("sig_t",         300),
    sig_f:         n("sig_f",         350),
    sig_c:         n("sig_c",         230),
  };
}

// ============================================================
//  CALCULAR
// ============================================================
function calcular() {
  const btn = id("btn-calc");
  btn.textContent = "⏳ Calculando…"; btn.disabled = true;
  setTimeout(() => {
    let res;
    try { res = calcularPoste(lerDados()); }
    catch(e) {
      btn.textContent = "▶ Calcular"; btn.disabled = false;
      alert("Erro no cálculo: " + e.message); console.error(e); return;
    }
    btn.textContent = "▶ Calcular"; btn.disabled = false;
    id("estado-vazio").style.display = "none";
    id("area-res").style.display     = "block";
    preencherAviso(res);
    preencherCards(res);
    desenharPoste(res);
    preencherTabela(res);
    id("col-resultados").scrollTop = 0;
  }, 30);
}

// ============================================================
//  AVISO
// ============================================================
function preencherAviso(res) {
  const el = id("aviso-geral");
  const ok = res.todos_ok && res.flecha_ok;
  if (ok) {
    el.className   = "aviso-geral av-ok";
    el.textContent = "✓ Poste APROVADO — todos os segmentos atendem CS ≥ " +
      res.params.CS_min + " e deflexão dentro do limite.";
  } else {
    el.className = "aviso-geral av-fail";
    const p = [];
    if (!res.todos_ok)  p.push("algum segmento não atingiu CS ≥ " + res.params.CS_min);
    if (!res.flecha_ok) p.push("flecha " + ar(res.flecha_total) + " mm excede limite de " + ar(res.flecha_limite) + " mm");
    el.textContent = "✗ Atenção: " + p.join("; ") + ".";
  }
}

// ============================================================
//  CARDS — sem o card de camadas
// ============================================================
function preencherCards(res) {
  setCard("card-flecha",
    ar(res.flecha_total) + " mm",
    ar(res.flecha_pct,1) + "% da altura " + (res.flecha_ok ? "✓" : "✗"),
    res.flecha_ok);
  setCard("card-cs",
    ar(res.CS_minimo, 2),
    "mín. requerido: " + res.params.CS_min,
    res.CS_minimo >= res.params.CS_min);
  setCard("card-peso",
    ar(res.peso_total) + " kg",
    "peso estimado", true);
  setCard("card-fibra",
    ar(res.consumo_fibra) + " kg",
    "fibra (" + res.params.pct_fibra + "%)", true);
  setCard("card-resina",
    ar(res.consumo_resina) + " kg",
    "resina (" + res.params.pct_resina + "%)", true);
  setCard("card-cat",
    ar(res.consumo_catalis, 2) + " kg",
    "catalisador (3% resina)", true);
}

function setCard(cardId, val, sub, ok) {
  const c = id(cardId);
  c.querySelector(".card-s-val").textContent = val;
  const s = c.querySelector(".card-s-sub");
  s.textContent = sub;
  s.style.color = ok ? "var(--verde)" : "var(--verm)";
}

// ============================================================
//  SVG — perfil cônico + curva de deformação
//  Escala corrigida: proporção real de poste (alto e estreito)
// ============================================================
function desenharPoste(res) {
  const svg = id("svg-poste");
  svg.innerHTML = "";
  const segs = res.segmentos;
  if (!segs.length) return;

  const W=680, H=380;
  const mL=56, mR=140, mT=20, mB=20;
  const aW = W - mL - mR;   // largura disponível para o poste
  const aH = H - mT - mB;   // altura disponível
  const cx  = mL + aW / 2;

  const alt    = res.params.altura;
  const De_max = Math.max(...segs.map(s => s.De_mm));

  // Escala: o poste deve parecer um poste — muito mais alto que largo
  // Calculamos ambas as escalas e usamos a mais restritiva
  const escV = aH / (alt * 1000);                  // px por mm vertical
  // Para a escala horizontal, limitamos o diâmetro a no máximo 15% da altura visual
  const max_largura_px = aH * 0.12;                // 12% da altura = proporção realista
  const escH = Math.min(
    (aW / 2) / (De_max / 2),                       // escala natural
    max_largura_px / (De_max / 2)                   // escala limitada
  );

  const toY  = pos_m  => mT + aH - (pos_m / alt) * aH;
  const toXr = d_mm   => cx + (d_mm / 2) * escH;
  const toXl = d_mm   => cx - (d_mm / 2) * escH;

  // Polígono externo
  const er=[], el2=[];
  segs.forEach(s => { er.push(toXr(s.De_mm)+","+toY(s.pos)); el2.push(toXl(s.De_mm)+","+toY(s.pos)); });
  svgEl(svg,"polygon",{points:[...er,...[...el2].reverse()].join(" "),fill:"#dbeafe",stroke:"#1a56db","stroke-width":"1.5"});

  // Vazio interno
  const ir=[], il2=[];
  segs.forEach(s => { ir.push(toXr(s.Di_mm)+","+toY(s.pos)); il2.push(toXl(s.Di_mm)+","+toY(s.pos)); });
  svgEl(svg,"polygon",{points:[...ir,...[...il2].reverse()].join(" "),fill:"white",stroke:"#93c5fd","stroke-width":"1"});

  // Hachura empotramiento
  const y_solo = toY(res.params.L_emp);
  svgEl(svg,"rect",{x:mL-8,width:aW+16,y:y_solo,height:H-mB-y_solo,fill:"#fef3c7",opacity:"0.5"});
  svgEl(svg,"line",{x1:mL-12,x2:W-mR+12,y1:y_solo,y2:y_solo,stroke:"#92400e","stroke-width":"1.5","stroke-dasharray":"6,4"});
  svgTxt(svg,mL-14,y_solo-5,"Nível do solo","end","#92400e",9);

  // Escala vertical
  for (let h=0; h<=alt; h++) {
    const y=toY(h);
    svgEl(svg,"line",{x1:mL-5,x2:mL,y1:y,y2:y,stroke:"#94a3b8","stroke-width":"1"});
    svgTxt(svg,mL-7,y+3,h+"m","end","#64748b",9);
  }

  // Cotas Ø
  const s_topo=segs[segs.length-1], s_base=segs[0];
  if (s_topo) svgTxt(svg,toXr(s_topo.De_mm)+5,toY(s_topo.pos)+3,"Ø"+ar(s_topo.De_mm)+"mm","start","#1a56db",9);
  if (s_base) svgTxt(svg,toXr(s_base.De_mm)+5,toY(s_base.pos)+3,"Ø"+ar(s_base.De_mm)+"mm","start","#1a56db",9);

  // Curva de deformação (à direita do perfil, dentro de mR)
  const segs_livres = segs.filter(s => !s.empotrado);
  if (segs_livres.length > 1) {
    const w_max  = Math.max(...segs_livres.map(s => s.w_mm), 1);
    const escDef = (mR - 30) / w_max;

    const x_eng = toXr(segs_livres[0].De_mm);
    const y_eng = toY(res.params.L_emp);

    const pts = segs_livres.map(s => (toXr(s.De_mm) + s.w_mm*escDef)+","+toY(s.pos));
    svgEl(svg,"polyline",{
      points:(x_eng+","+y_eng+" ")+pts.join(" "),
      fill:"none",stroke:"#16a34a","stroke-width":"2","stroke-dasharray":"5,3",opacity:"0.95"
    });

    const s_top = segs_livres[segs_livres.length-1];
    const x_top = toXr(s_top.De_mm) + s_top.w_mm*escDef;
    const y_top = toY(s_top.pos);
    svgEl(svg,"circle",{cx:x_top,cy:y_top,r:"4",fill:"#16a34a"});
    svgTxt(svg,x_top+7,y_top+4,ar(res.flecha_total,1)+" mm","start","#16a34a",10);

    svgEl(svg,"line",{x1:x_eng,x2:x_eng,y1:y_eng,y2:y_top,stroke:"#cbd5e1","stroke-width":"1","stroke-dasharray":"2,3"});
  }

  // Seta de carga
  const y_topo = toY(alt);
  const x_seta = toXr(s_topo?.De_mm ?? 0);
  svgEl(svg,"line",{x1:x_seta-32,x2:x_seta-2,y1:y_topo,y2:y_topo,stroke:"#d97706","stroke-width":"1.5"});
  svgEl(svg,"polygon",{points:x_seta+","+y_topo+" "+(x_seta-8)+","+(y_topo-4)+" "+(x_seta-8)+","+(y_topo+4),fill:"#d97706"});
  svgTxt(svg,x_seta-34,y_topo-5,"F="+res.params.F_nom+" daN","end","#d97706",9);

  // Legenda
  const lx=W-mR+8, ly=mT+8;
  svgEl(svg,"line",{x1:lx,x2:lx+14,y1:ly+4,y2:ly+4,stroke:"#16a34a","stroke-width":"2","stroke-dasharray":"5,3"});
  svgTxt(svg,lx+18,ly+8,"Deformação","start","#16a34a",9);
  svgEl(svg,"rect",{x:lx,y:ly+14,width:14,height:8,fill:"#dbeafe",stroke:"#1a56db","stroke-width":"1"});
  svgTxt(svg,lx+18,ly+22,"Perfil","start","#1a56db",9);
}

function svgEl(p,t,a){const e=document.createElementNS("http://www.w3.org/2000/svg",t);Object.entries(a).forEach(([k,v])=>e.setAttribute(k,v));p.appendChild(e);return e;}
function svgTxt(p,x,y,t,anc,col,sz){const e=document.createElementNS("http://www.w3.org/2000/svg","text");e.setAttribute("x",x);e.setAttribute("y",y);e.setAttribute("text-anchor",anc||"start");e.setAttribute("fill",col||"#64748b");e.setAttribute("font-size",sz||10);e.setAttribute("font-family","DM Mono, monospace");e.textContent=t;p.appendChild(e);}

// ============================================================
//  TABELA
// ============================================================
function preencherTabela(res) {
  const tbody  = id("tbody-res");
  tbody.innerHTML = "";
  const CS_min    = res.params.CS_min;
  const n_helices = res.n_helices;

  res.segmentos.forEach(s => {
    const tr = document.createElement("tr");
    if (s.empotrado) {
      tr.innerHTML = `
        <td class="c-dest">${s.pos.toFixed(2)}</td>
        <td class="c-dim">${n_helices}</td>
        <td class="c-dim">${s.n_cam}</td>
        <td class="c-dim">—</td>
        <td class="c-dim">—</td>
        <td class="c-dim">Empotramiento</td>`;
    } else {
      const csClass = s.CS_real >= CS_min*1.3 ? "c-ok" : s.CS_real >= CS_min ? "c-av" : "c-bad";
      const ok = s.CS_real >= CS_min;
      tr.innerHTML = `
        <td class="c-dest">${s.pos.toFixed(2)}</td>
        <td class="c-dest" style="text-align:center">${n_helices}</td>
        <td class="c-dest" style="text-align:center">${s.n_cam}</td>
        <td>${ar(s.t_fin,2)}</td>
        <td class="${csClass}">${ar(s.CS_real,2)}</td>
        <td class="${ok?'c-ok':'c-bad'}">${ok?"✓ ok":"✗ falha"}</td>`;
    }
    tbody.appendChild(tr);
  });
}

// ============================================================
//  PDF
// ============================================================
function gerarPDF() {
  if (!window.jspdf) {
    const s=document.createElement("script");
    s.src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
    s.onload=_gerarPDF; document.head.appendChild(s);
  } else _gerarPDF();
}

function _gerarPDF() {
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({orientation:"portrait",unit:"mm",format:"a4"});
  const dados=lerDados(), res=calcularPoste(dados);
  const mg=18; let y=22;
  const tit=t=>{doc.setFontSize(10);doc.setFont("helvetica","bold");doc.setFillColor(23,25,35);doc.rect(mg,y-4,174,7,"F");doc.setTextColor(59,130,246);doc.text(t,mg+2,y+0.5);y+=9;doc.setTextColor(0);};
  const lin=(r,v)=>{doc.setFontSize(9);doc.setFont("helvetica","normal");doc.setTextColor(80);doc.text(r,mg,y);doc.setTextColor(30);doc.text(String(v),mg+88,y);y+=5.5;};

  doc.setFillColor(26,86,219);doc.rect(0,0,210,15,"F");
  doc.setTextColor(255,255,255);doc.setFontSize(12);doc.setFont("helvetica","bold");
  doc.text("Postes PRFV — Memorial de Cálculo",mg,10);
  doc.setTextColor(0);y=24;

  tit("1. Identificação");
  lin("Carga nominal (F)",dados.F_nom+" daN");lin("Altura total",dados.altura+" m");
  lin("CS mínimo requerido",dados.CS_min);lin("Flecha máxima",dados.flecha_max+"% da altura");y+=2;

  tit("2. Geometria");
  lin("Altura de engastamento",dados.L_emp+" m");lin("Ø Base (interno)",dados.D_base+" mm");
  lin("Ø Topo (interno)",dados.D_topo+" mm");y+=2;

  tit("3. Produção");
  lin("Ângulo de bobinamento","±"+dados.angulo+"°");lin("Nº de fios",dados.n_fios);
  lin("Largura de pente",dados.largura_pente+" mm");lin("TEX da fibra",dados.tex+" g/km");
  lin("Nº de hélices calculado",res.n_helices);lin("% fibra / resina",dados.pct_fibra+"% / "+dados.pct_resina+"%");y+=2;

  tit("4. Resultados Globais");
  lin("Flecha total",ar(res.flecha_total)+" mm ("+ar(res.flecha_pct,1)+"%)");
  lin("Limite de flecha",ar(res.flecha_limite)+" mm");
  lin("CS mínimo calculado",ar(res.CS_minimo,2));
  lin("Camadas (mín – máx)",res.cam_min+" – "+res.cam_max);
  lin("Peso final",ar(res.peso_total)+" kg");
  lin("Consumo de fibra",ar(res.consumo_fibra)+" kg");
  lin("Consumo de resina",ar(res.consumo_resina)+" kg");
  lin("Consumo de catalisador",ar(res.consumo_catalis,2)+" kg");
  lin("Aprovado",(res.todos_ok&&res.flecha_ok)?"SIM":"NÃO");

  doc.addPage();y=20;
  tit("5. Resultados por Segmento");y+=2;

  const cols=[22,22,22,34,32,42];
  const hdrs=["Seg(m)","Hélices","Camadas","Esp.(mm)","CS real","Status"];
  doc.setFontSize(8);doc.setFont("helvetica","bold");
  doc.setFillColor(28,32,48);doc.rect(mg,y-3,174,7,"F");
  let x=mg;
  hdrs.forEach((h,i)=>{doc.setTextColor(100,116,139);doc.text(h,x+1,y+1);x+=cols[i];});y+=8;

  res.segmentos.forEach(s=>{
    if(y>275){doc.addPage();y=20;}
    doc.setFont("helvetica","normal");
    const status=s.empotrado?"Empotramiento":(s.CS_real>=dados.CS_min?"OK":"FAIL");
    const vals=[s.pos.toFixed(2),res.n_helices.toString(),s.n_cam.toString(),
      s.empotrado?"—":ar(s.t_fin,2).toString(),
      (s.CS_real&&s.CS_real<9000)?ar(s.CS_real,2).toString():"—",status];
    x=mg;
    vals.forEach((v,i)=>{
      const fail=(i===5&&v==="FAIL")||(i===4&&!s.empotrado&&s.CS_real<dados.CS_min);
      doc.setTextColor(fail?220:50,fail?38:50,fail?38:50);
      doc.text(v,x+1,y+3);x+=cols[i];
    });
    doc.setDrawColor(40,45,65);doc.line(mg,y+5,mg+174,y+5);y+=6.5;
  });

  const np=doc.getNumberOfPages();
  for(let i=1;i<=np;i++){doc.setPage(i);doc.setFontSize(7);doc.setTextColor(150);doc.text("Postes PRFV — Memorial de Cálculo — Pág "+i+"/"+np,mg,291);}

  const dt=new Date().toLocaleDateString("pt-BR").replace(/\//g,"-");
  doc.save("memorial_poste_"+dados.F_nom+"daN_"+dados.altura+"m_"+dt+".pdf");
}

const id=i=>document.getElementById(i);
const n=(i,def)=>parseFloat(id(i)?.value)||def;
const ar=(v,c=0)=>(v===null||v===undefined||isNaN(v))?"—":parseFloat(v.toFixed(c));
