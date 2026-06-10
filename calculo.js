// ============================================================
//  calculo.js — Motor de cálculo — Postes PRFV
//  Fórmulas extraídas diretamente da planilha calibrada
// ============================================================

function calcularPoste(dados) {

  const altura      = dados.altura;
  const L_emp       = dados.L_emp;
  const D_base_mm   = dados.D_base;
  const D_topo_mm   = dados.D_topo;
  const F_daN       = dados.F_nom;        // daN — usado diretamente na fórmula da flecha
  const F_N         = dados.F_nom * 10;   // N   — usado no momento e tensão
  const CS_min      = dados.CS_min;
  const flecha_max_pct = dados.flecha_max;

  const angulo_graus = dados.angulo;
  const n_fios       = dados.n_fios;
  const larg_pente   = dados.largura_pente;
  const tex          = dados.tex;
  const pct_fibra    = dados.pct_fibra  / 100;
  const pct_resina   = dados.pct_resina / 100;

  const Ef = dados.Ef; const nuf = dados.nuf; const df = dados.df;
  const Em = dados.Em; const num = dados.num; const dm = dados.dm;
  const sig_f = dados.sig_f;

  const L_util     = altura - L_emp;
  const flecha_lim = (flecha_max_pct / 100) * altura * 1000;
  const angulo_rad = angulo_graus * Math.PI / 180;

  // ------ PASSO 1: Módulos ------
  const vol_f = pct_fibra  / df;
  const vol_m = pct_resina / dm;
  const vol_T = vol_f + vol_m;
  const Vf = vol_f / vol_T;
  const Vm = vol_m / vol_T;

  const E1  = Vf*Ef + Vm*Em;
  const E2  = (Em/(1-num*num))*(1+0.85*Vf*Vf) /
              (Math.pow(1-Vf,1.25)+(Em/Ef)*Vf/(1-num*num));
  const n12 = Vf*nuf + Vm*num;
  const n21 = n12*E2/E1;
  const G12 = Em*(1+0.6*Math.pow(Vf,0.5)) /
              (Math.pow(1-Vf,1.25)+Vf/(1-num*num));
  const dens = Vf*df + Vm*dm;

  // ------ PASSO 2: Matriz Q ------
  const dQ=1-n12*n21;
  const Q11=E1/dQ; const Q12=n21*E1/dQ;
  const Q22=E2/dQ; const Q66=G12;

  // ------ PASSO 3: Qxy± e Qxy total ------
  function calcQxy(th) {
    const c=Math.cos(th),s=Math.sin(th),c2=c*c,s2=s*s;
    return {
      xx: Q11*c2*c2+2*(Q12+2*Q66)*s2*c2+Q22*s2*s2,
      yy: Q11*s2*s2+2*(Q12+2*Q66)*s2*c2+Q22*c2*c2,
      xy: (Q11+Q22-4*Q66)*s2*c2+Q12*(s2*s2+c2*c2),
      zz: (Q11+Q22-2*Q12-2*Q66)*s2*c2+Q66*(s2*s2+c2*c2),
    };
  }
  const Qp=calcQxy(angulo_rad), Qn=calcQxy(-angulo_rad);
  const Qxy={xx:Qp.xx+Qn.xx, yy:Qp.yy+Qn.yy, xy:Qp.xy+Qn.xy, zz:Qp.zz+Qn.zz};

  // ------ PASSO 4: Número de hélices ------
  // ARRED.CIMA(Øbase_mm × π / largura_pente)
  const n_helices = Math.ceil(D_base_mm * Math.PI / larg_pente);

  // ------ PASSO 5: Espessura por camada ------
  // Fórmula exata da planilha (célula D, E, K, L, F):
  //   ld [mm] = (Di × π / n_hel) × cos(θ)
  //   C       = 2 × n_fios × TEX / (ld / 1000)   ← fator 2 (ida+volta)
  //   t_fibra  = C / (df × 1e6)
  //   t_resina = C × (pct_r / pct_f) / dm / 1e6
  //   t_cam    = t_fibra + t_resina
  // t_final do segmento = n_cam × t_cam + 0.34 × n_cam   (giros de amarre)
  function espessuraCamada(Di_mm) {
    const ld      = (Di_mm * Math.PI / n_helices) * Math.cos(angulo_rad);
    const C       = 2 * n_fios * tex / (ld / 1000);
    const t_f     = C / (df * 1e6);
    const t_r     = C * (pct_resina / pct_fibra) / dm / 1e6;
    return { t: t_f + t_r, C, ld };
  }

  // ------ SEGMENTOS ------
  const segs_pos = [0.5];
  if (L_emp > 0.5 && Math.abs(L_emp % 0.5) > 0.01)
    segs_pos.push(parseFloat(L_emp.toFixed(3)));
  let p = Math.ceil(L_emp / 0.5) * 0.5;
  if (p <= 0.5) p = 1.0;
  while (p <= altura + 0.001) { segs_pos.push(parseFloat(p.toFixed(2))); p += 0.5; }
  const segs_unicos = [...new Set(segs_pos)].sort((a,b) => a-b);

  const conicidade = (D_base_mm - D_topo_mm) / altura; // mm/m

  // ------ FUNÇÃO calcSeg ------
  function calcSeg(pos, t_fin_total, Di_mm) {
    const De_mm = Di_mm + 2 * t_fin_total;
    const De_cm = De_mm / 10, Di_cm = Di_mm / 10;

    const Qxx_t=Qxy.xx*t_fin_total, Qyy_t=Qxy.yy*t_fin_total, Qxy_t=Qxy.xy*t_fin_total;
    const E1_seg = t_fin_total > 0
      ? (Qxx_t - (Qxy_t*Qxy_t)/Qyy_t) / t_fin_total
      : E1;
    const I_cm4 = (Math.PI/64)*(Math.pow(De_cm,4)-Math.pow(Di_cm,4));

    if (pos <= L_emp) {
      return { pos, Di_mm, De_mm, t_fin_total, I_cm4, E1_seg,
               empotrado:true, w_mm:0, M_daNcm:0, W_cm3:0, S_MPa:0, CS:null };
    }

    // Deflexão — fórmula exata da planilha (célula AK):
    // w = F[daN] × 0.5² × (3×pos − 0.5) × 1e7 / (6 × E1[N/mm²] × I[cm⁴])
    const w_mm = (F_daN * 0.25 * (3*pos - 0.5) * 1e7) / (6 * E1_seg * I_cm4);

    // Momento — distância do topo ao segmento (em cm, pois F está em daN)
    const dist_topo_cm = (altura - pos) * 100;
    const M_daNcm = F_daN * dist_topo_cm;

    // Módulo resistente W (cm³)
    const W_cm3 = (Math.PI/32)*(Math.pow(De_cm,4)-Math.pow(Di_cm,4))/De_cm;

    // Tensão (S em kgf/cm² → MPa)
    const S_kgf = W_cm3 > 0 ? M_daNcm / W_cm3 : 0;
    const S_MPa = S_kgf * 0.0981;
    const CS    = S_MPa > 0 ? sig_f / S_MPa : 9999;

    return { pos, Di_mm, De_mm, t_fin_total, I_cm4, E1_seg,
             empotrado:false, w_mm, M_daNcm, W_cm3, S_MPa, CS };
  }

  // ------ LOOP PRINCIPAL ------
  const resultados = [];
  let peso_total = 0;

  for (let i = 0; i < segs_unicos.length; i++) {
    const pos    = segs_unicos[i];
    const Di_mm  = D_topo_mm + conicidade * (altura - pos);

    const esp = espessuraCamada(Di_mm);
    const t1  = esp.t;   // espessura de 1 camada (sem amarre)
    const s1  = calcSeg(pos, t1, Di_mm);

    let n_cam, s_final;

    if (s1.empotrado) {
      n_cam = 2;
      const t_fin = n_cam * t1 + 0.34 * n_cam;
      s_final = calcSeg(pos, t_fin, Di_mm);
    } else {
      // n_cam = ARRED.CIMA(CS_min / CS_1cam), mínimo 2
      n_cam = s1.CS >= CS_min ? 1 : Math.ceil(CS_min / s1.CS);
      n_cam = Math.max(n_cam, 2);
      n_cam = Math.min(n_cam, 50);
      const t_fin = n_cam * t1 + 0.34 * n_cam;  // + giros de amarre
      s_final = calcSeg(pos, t_fin, Di_mm);
    }

    const t_fin_total = n_cam * t1 + 0.34 * n_cam;

    // ------ PESO — fórmula da planilha ------
    // Volume = (π/4 × (De_cm² − Di_cm²)) × comp_cm   [cm³]
    // Peso   = Volume × dens[g/cm³] / 1000            [kg]
    // comp_m = distância até o segmento anterior (ou pos para o primeiro)
    const pos_ant   = i > 0 ? segs_unicos[i-1] : 0;
    const comp_m    = pos - pos_ant;
    const comp_cm   = comp_m * 100;          // metros → cm (unidade consistente com De_fc, Di_fc)
    const De_fc     = s_final.De_mm / 10;   // mm → cm
    const Di_fc     = Di_mm / 10;           // mm → cm
    const peso_seg  = (Math.PI/4 * (De_fc*De_fc - Di_fc*Di_fc)) * comp_cm * dens / 1000;
    peso_total += peso_seg;

    resultados.push({
      pos, Di_mm,
      De_mm:        s_final.De_mm,
      t_cam:        t1,
      t_cam_amarre: t1 + 0.34,
      n_cam,
      t_fin:        t_fin_total,
      CS_1cam:      s1.CS,
      CS_real:      s_final.CS,
      w_mm:         s_final.empotrado ? 0 : s_final.w_mm,
      M_daNcm:      s_final.M_daNcm,
      W_cm3:        s_final.W_cm3,
      S_MPa:        s_final.S_MPa,
      I_cm4:        s_final.I_cm4,
      E1_seg:       s_final.E1_seg,
      empotrado:    s_final.empotrado,
      peso_seg,
    });
  }

  // ------ PASSO 9: Resultados ------
  // Flecha total = SOMA de todos os w_seg (conforme planilha SUM(AK132:AK169))
  const segs_livres   = resultados.filter(r => !r.empotrado);
  const flecha_total  = segs_livres.reduce((s, r) => s + r.w_mm, 0);
  const flecha_pct    = (flecha_total / (altura * 1000)) * 100;
  const flecha_ok     = flecha_total <= flecha_lim;

  const cs_vals  = segs_livres.filter(r => r.CS_real !== null && r.CS_real < 9000).map(r => r.CS_real);
  const CS_minimo = cs_vals.length ? Math.min(...cs_vals) : 0;
  const todos_ok  = cs_vals.every(cs => cs >= CS_min);

  const consumo_fibra   = peso_total * pct_fibra;
  const consumo_resina  = peso_total * pct_resina;
  const consumo_catalis = consumo_resina * 0.03;

  const n_cam_vals = segs_livres.map(r => r.n_cam);
  const cam_min = n_cam_vals.length ? Math.min(...n_cam_vals) : 0;
  const cam_max = n_cam_vals.length ? Math.max(...n_cam_vals) : 0;

  return {
    Vf, Vm, E1, E2, n12, n21, G12, dens, n_helices,
    flecha_total, flecha_pct, flecha_ok, flecha_limite: flecha_lim,
    CS_minimo, todos_ok,
    peso_total, consumo_fibra, consumo_resina, consumo_catalis,
    cam_min, cam_max,
    segmentos: resultados,
    params: dados,
  };
}
