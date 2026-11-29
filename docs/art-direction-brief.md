# Direção visual — Nethar · Última Vigília

## Intenção
Dark fantasy brutal, silhuetas agressivas, metal gasto e ossos. Referência temática: peso e horror de Berserk (sem copiar personagens).

## Técnico
- Canvas nativo: **96×96** PNG com alpha
- Equipamento: folhas no estilo dos heróis → fatiadas → grade por tier (`tools/refazer-itens-qualidade-heroi.mjs`); fontes em `assets/images/gear-source/`
- Monstros/bosses/materiais: `tools/refazer-criaturas-materiais.mjs` (bosses preferem `boss-solo-*`); fontes em `assets/images/creature-source/`
- Pós-processamento compartilhado: `tools/lib-sprite-polish.mjs` (alpha binário, solidify/morph-close, underpaint, median, nearest, contorno — sem detalhe semi-transparente)
- Elyr (zona 8): arte dedicada em `assets/images/spritecook/` / `boss-solo-8.png`
- Filtro: `image-rendering: pixelated`
- Contorno: `#0a0809` 1px lógico
- Orientação nativa das criaturas novas: **direita** (flip no combate)

## Paleta base
| Papel | Hex |
| --- | --- |
| Void | `#0a0809` |
| Ferro | `#3a3d42` `#6b7078` `#a8adb4` |
| Ferrugem | `#5a2a1e` `#8b3d28` |
| Sangue seco | `#4a1218` `#7a1f28` |
| Osso | `#c9b896` `#e8dcc0` |
| Ouro maldito | `#8a6a2e` `#d4b05a` |
| Éter | `#3a2a5a` `#7b5cff` |
| Brasa | `#c45a22` `#f0a040` |

## Riqueza por tier (0–9)
0–2: ferro simples · 3–5: runas/ornamento · 6–8: gemas e glow · 9: aura abissal

## Raridade (UI)
A sprite base não muda por raridade; o impacto vem de `--rar61` (borda, glow, shimmer) escalado 0–4.

## Famílias
Itens (slot×classe×tier) · monstros (zona×índice) · bosses (zona, aura única) · materiais/relíquias
