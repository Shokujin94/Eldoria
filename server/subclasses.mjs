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
  Object.freeze({hp:1.06,reduction:.02}),
  Object.freeze({special:1.035,damage:1.04}),
  Object.freeze({heal:.04,critMult:.12})
 ])
});

const subclassLore=Object.freeze({
 war:Object.freeze([
  Object.freeze(['Dano bruto e sangramento','Guerreiros que trocam o escudo pela fúria; cada ferida aberta alimenta o próximo golpe.','Sinergia: sangramento + execução; pune alvos feridos.']),
  Object.freeze(['Tanque e contra-ataque','Sentinelas da Vigília que seguram a linha enquanto o inimigo se desgasta.','Sinergia: guarda + redução de dano; sobrevive a chefes longos.']),
  Object.freeze(['Duelo e precisão','Espadachins que vencem com técnica: críticos frequentes e cortes que expõem.','Sinergia: crítico + exposição; ritmo marcial acelera a cadência.'])
 ]),
 ranger:Object.freeze([
  Object.freeze(['Crítico à distância','Atiradores de elite que fazem cada flecha contar.','Sinergia: marca fatal + crítico; forte em alcance longo.']),
  Object.freeze(['Veneno e evasão','Patrulheiros que desgastam o inimigo e evitam golpes.','Sinergia: veneno + lentidão; esquiva elevada.']),
  Object.freeze(['Chefes e arenas','Caçadores de titãs: dano concentrado e crítico leve em dungeons, chefes e provações.','Sinergia: marca do algoz + lentidão; bônus de dano só em arenas.'])
 ]),
 mage:Object.freeze([
  Object.freeze(['Fogo e explosão','Piromantes que acumulam queimadura e detonam em habilidades.','Sinergia: queimadura + habilidades especiais.']),
  Object.freeze(['Gelo e controle','Criomantes que congelam o campo e resistem a golpes.','Sinergia: lentidão/congelamento + PV e redução de dano.']),
  Object.freeze(['Mana e éter','Arcanistas que transformam reserva de mana em poder arcano e críticos de habilidade.','Sinergia: PM alto + habilidades fortalecidas.'])
 ]),
 cleric:Object.freeze([
  Object.freeze(['Dano sagrado','Inquisidores que punem com fé e luz.','Sinergia: exposição + habilidades sagradas.']),
  Object.freeze(['Escudo e defesa','Templários que sustentam a linha com guarda e vida.','Sinergia: guarda + PV elevado.']),
  Object.freeze(['Cura e suporte','Curandeiros cujo poder de cura é muito superior.','Sinergia: cura potente + sobrevivência prolongada.'])
 ]),
 necro:Object.freeze([
  Object.freeze(['Servos e legião','Senhores dos Ossos comandam dois servos de longa duração e ganham vida extra.','Sinergia: servos + lentidão; ganha PV e leve redução de dano.']),
  Object.freeze(['Maldições e veneno','Tecelões que espalham veneno e expõem o alvo; servos mais fortes contra afligidos.','Sinergia: veneno/exposição + servos; ganha dano e potência especial.']),
  Object.freeze(['Sangue e sacrifício','Ceifadores que sacrificam servos para curar e atingir críticos devastadores.','Sinergia: sangramento + sacrifício; cura e dano crítico.'])
 ])
});

/** Editorial trade-offs — display only; combat still uses subclassBonuses alone. */
const subclassTradeOffs=Object.freeze({
 war:Object.freeze([
  Object.freeze(['Menos sustentação: PV e redução ficam para os outros caminhos.','Alta exposição se o sangramento não matar rápido.']),
  Object.freeze(['Dano pessoal mais baixo que o caminho de fúria.','Depende de guarda e tempo de pelea longo.']),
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
 return l?'+'+pct(l[1]?v-1:v)+(l[1]?'% ':' p.p. ')+l[0]:null;
}).filter(Boolean);

export const oathRankMeta=Object.freeze([
 Object.freeze({tier:1,label:'Disciplina',level:30,zone:2}),
 Object.freeze({tier:2,label:'Doutrina',level:60,zone:5}),
 Object.freeze({tier:3,label:'Domínio',level:90,zone:8})
]);

export const subclassCards=(cl,chosen=null)=>combat.subclassInfo(cl).map((info,i)=>{
 const lore=subclassLore[cl]?.[i]||['','',''];
 const bonuses=subclassBonuses[cl][i]??{};
 return {
  index:i,
  name:info.name,
  element:info.element,
  role:lore[0],
  lore:lore[1],
  synergy:lore[2],
  tradeOffs:subclassTradeOffs[cl]?.[i]||[],
  bonuses,
  bonusLines:subclassBonusLines(bonuses),
  passives:info.passives,
  active:info.active,
  path:info.path,
  oathRanks:oathRankMeta,
  chosen:chosen===i
 };
});
