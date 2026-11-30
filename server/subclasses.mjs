/**
 * Subclass presentation + combat modifiers.
 * Stats consume `subclassBonuses`; UI consumes `subclassCards` (display-only extras allowed).
 */
import * as combat from './combat.mjs';

export const subclassBonuses=Object.freeze({
 war:Object.freeze([
  Object.freeze({damage:1.25}),
  Object.freeze({hp:1.25,reduction:.18}),
  Object.freeze({crit:.10,critMult:.35})
 ]),
 ranger:Object.freeze([
  Object.freeze({crit:.12,critMult:.30}),
  Object.freeze({dodge:.15,damage:1.12}),
  Object.freeze({arenaDamage:1.35,crit:.04})
 ]),
 mage:Object.freeze([
  Object.freeze({special:1.30,damage:1.12}),
  Object.freeze({reduction:.20,hp:1.10}),
  Object.freeze({special:1.10,critMult:.15})
 ]),
 cleric:Object.freeze([
  Object.freeze({damage:1.22,special:1.20}),
  Object.freeze({hp:1.20,reduction:.15}),
  Object.freeze({healMultiplier:1.80})
 ]),
 necro:Object.freeze([
  Object.freeze({hp:1.10,reduction:.035,special:1.04}),
  Object.freeze({special:1.08,damage:1.06}),
  Object.freeze({heal:.05,critMult:.14,damage:1.04})
 ])
});

const subclassLore=Object.freeze({
 war:Object.freeze([
  Object.freeze(['Dano bruto e sangramento','Berserkers da Vigília que trocam o escudo pela fúria; cada ferida aberta alimenta a execução.','Sinergia: sangramento + execução; pune alvos feridos e consome Ímpeto em carnificina.']),
  Object.freeze(['Tanque e contra-ataque','Guardiões que seguram a linha com muralha e retaliação enquanto o inimigo se desgasta.','Sinergia: guarda + redução; sobrevive a chefes longos e devolve pressão.']),
  Object.freeze(['Duelo e precisão','Mestres de armas que vencem com técnica: críticos, exposição e cadência marcial.','Sinergia: crítico + exposição; ritmo acelera a cadência e o duelo.'])
 ]),
 ranger:Object.freeze([
  Object.freeze(['Crítico à distância','Atiradores que fazem cada flecha contar em alcance longo e marcas fatais.','Sinergia: marca fatal + crítico; forte quando mantém distância.']),
  Object.freeze(['Veneno e evasão','Patrulheiros que desgastam com toxinas, lentidão e esquiva nas trilhas.','Sinergia: veneno + lentidão; esquiva elevada no corpo a corpo.']),
  Object.freeze(['Chefes e arenas','Caçadores de titãs: dano concentrado em dungeon, chefe e provação.','Sinergia: marca do algoz + lentidão; bônus de arena fora da caça aberta.'])
 ]),
 mage:Object.freeze([
  Object.freeze(['Fogo e explosão','Piromantes que acumulam queimadura e detonam habilidades especiais.','Sinergia: queimadura + especial; troca resiliência por burst.']),
  Object.freeze(['Gelo e controle','Criomantes que congelam o campo, compram tempo e resistem a golpes.','Sinergia: lentidão/congelamento + PV e redução de dano.']),
  Object.freeze(['Mana e éter','Arcanistas que transformam reserva de PM em poder arcano e shock.','Sinergia: PM alto + habilidades fortalecidas e convergência elemental.'])
 ]),
 cleric:Object.freeze([
  Object.freeze(['Dano sagrado','Inquisidores que punem com fé, exposição e luz abrasadora.','Sinergia: exposição + habilidades sagradas; burst em troca de sustentação.']),
  Object.freeze(['Escudo e defesa','Templários que sustentam a linha com guarda, PV e juramento de ferro.','Sinergia: guarda + PV elevado; ritmo mais lento na limpeza.']),
  Object.freeze(['Cura e suporte','Curandeiros cuja graça supera o burst — luta longa e milagres.','Sinergia: cura potente + regeneração; pouco burst ofensivo.'])
 ]),
 necro:Object.freeze([
  Object.freeze(['Servos e legião','Senhores dos Ossos erguem dois lacaios com papéis distintos — sentinela, arqueiro ou arauto — e sustentam a linha com PV extra.','Sinergia: dois servos + lentidão do proc; PV e redução cobrem erros de posicionamento.']),
  Object.freeze(['Maldições e veneno','Tecelões preparam o campo com peste e exposição; cada lacaio escala contra alvos afligidos.','Sinergia: veneno/exposição + potência de servo; especial e dano pessoal sobem juntos.']),
  Object.freeze(['Sangue e sacrifício','Ceifadores consumem o servo no golpe fortalecido para curar e desferir críticos devastadores.','Sinergia: sangramento + sacrifício; cura flat e multiplicador crítico.'])
 ])
});

/** Editorial copy (UI). Numeric penalties live in `subclassPenalties` and are applied in stats(). */
const subclassTradeOffs=Object.freeze({
 war:Object.freeze([
  Object.freeze(['Menos sustentação: PV e redução ficam para os outros caminhos.','Alta exposição se o sangramento não matar rápido.']),
  Object.freeze(['Dano pessoal mais baixo que o caminho de fúria.','Depende de guarda e tempo de luta longo.']),
  Object.freeze(['Sobrevive pior sem crítico.','Pouco foco em redução de dano ou cura.'])
 ]),
 ranger:Object.freeze([
  Object.freeze(['Frágil no corpo a corpo se a esquiva falhar.','Pouca redução de dano flat.']),
  Object.freeze(['DPS de pico menor que o caminho de crítico puro.','Precisa manter DoT/veneno ativo.']),
  Object.freeze(['Bônus de arena não ajuda em caçada aberta.','Crítico base mais tímido fora de DG/boss.'])
 ]),
 mage:Object.freeze([
  Object.freeze(['Baixa resiliência: um erro de posicionamento dói.','Mana e CD importam mais.']),
  Object.freeze(['Burst menor que piromancia.','Troca dano por controle e PV.']),
  Object.freeze(['Menos explosão imediata.','Exige manter PM alto para valer o caminho.'])
 ]),
 cleric:Object.freeze([
  Object.freeze(['Sobrevive pior que o caminho de escudo.','Aposta em matar antes de precisar curar.']),
  Object.freeze(['Dano ofensivo menor.','Ritmo mais lento em limpeza de packs.']),
  Object.freeze(['Pouco burst ofensivo.','Depende de cura/rotação longa para brilhar.'])
 ]),
 necro:Object.freeze([
  Object.freeze(['Dano pessoal menor; força está nos servos.','Gerência de invocações é obrigatória.']),
  Object.freeze(['Menos PV que o caminho de legião.','Precisa aplicar status para os servos escalarem.']),
  Object.freeze(['Sacrifício consome recursos de campo.','Sem servo ativo, a cura some.'])
 ])
});

/** Authoritative trade-offs: mult keys multiply bonuses (default 1); flat keys add (crit, reduction, …). */
export const subclassPenalties=Object.freeze({
 war:Object.freeze([
  Object.freeze({hp:.90}),
  Object.freeze({damage:.88}),
  Object.freeze({hp:.93})
 ]),
 ranger:Object.freeze([
  Object.freeze({hp:.94,reduction:-.02}),
  Object.freeze({damage:.94}),
  Object.freeze({})
 ]),
 mage:Object.freeze([
  Object.freeze({hp:.90}),
  Object.freeze({damage:.92}),
  Object.freeze({special:.94})
 ]),
 cleric:Object.freeze([
  Object.freeze({hp:.92}),
  Object.freeze({damage:.90}),
  Object.freeze({damage:.88,special:.92})
 ]),
 necro:Object.freeze([
  Object.freeze({damage:.94}),
  Object.freeze({hp:.94}),
  Object.freeze({hp:.93})
 ])
});

const MULT_KEYS=new Set(['damage','hp','special','arenaDamage','healMultiplier']);
export function mergeSubclassMods(cls,subclass){
 const bonus=subclassBonuses[cls]?.[subclass]??{};
 const pen=subclassPenalties[cls]?.[subclass]??{};
 const out={...bonus};
 for(const [k,v] of Object.entries(pen)){
  if(MULT_KEYS.has(k))out[k]=(out[k]??1)*v;
  else out[k]=(out[k]||0)+v;
 }
 return out;
}

const bonusLabels=Object.freeze({
 damage:Object.freeze(['dano',1]),
 hp:Object.freeze(['PV',1]),
 special:Object.freeze(['dano de habilidades',1]),
 arenaDamage:Object.freeze(['dano em dungeon/chefe/provação',1]),
 crit:Object.freeze(['chance crítica',0]),
 critMult:Object.freeze(['dano crítico',0]),
 dodge:Object.freeze(['esquiva',0]),
 reduction:Object.freeze(['redução de dano',0]),
 healMultiplier:Object.freeze(['potência de cura',1]),
 heal:Object.freeze(['cura',0])
});

const pct=n=>Math.round(n*100);

export const subclassBonusLines=b=>Object.entries(b||{}).map(([k,v])=>{
 const l=bonusLabels[k];
 if(!l)return null;
 if(MULT_KEYS.has(k)){
  const delta=pct(v-1);
  if(!delta)return null;
  return (delta>0?'+':'')+delta+'% '+l[0];
 }
 const delta=pct(v);
 if(!delta)return null;
 return (delta>0?'+':'')+delta+' p.p. '+l[0];
}).filter(Boolean);

export const oathRankMeta=Object.freeze([
 Object.freeze({tier:1,label:'Disciplina',level:30,zone:2}),
 Object.freeze({tier:2,label:'Doutrina',level:60,zone:5}),
 Object.freeze({tier:3,label:'Domínio',level:90,zone:8})
]);

export const subclassCards=(cl,chosen=null)=>combat.subclassInfo(cl).map((info,i)=>{
 const lore=subclassLore[cl]?.[i]||['','',''];
 const bonuses=subclassBonuses[cl][i]??{};
 const penalties=subclassPenalties[cl]?.[i]??{};
 const merged=mergeSubclassMods(cl,i);
 return {
  index:i,
  name:info.name,
  element:info.element,
  role:lore[0],
  lore:lore[1],
  synergy:lore[2],
  tradeOffs:subclassTradeOffs[cl]?.[i]||[],
  bonuses,
  penalties,
  bonusLines:subclassBonusLines(bonuses),
  penaltyLines:subclassBonusLines(Object.fromEntries(Object.entries(penalties).map(([k,v])=>[k,MULT_KEYS.has(k)?v:v]))),
  mergedLines:subclassBonusLines(merged),
  passives:info.passives,
  active:info.active,
  path:info.path,
  oathRanks:oathRankMeta,
  chosen:chosen===i
 };
});
