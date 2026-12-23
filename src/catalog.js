import { TEAMS } from '../public/teams.js';
export { TEAMS };

// Product lines the title reader understands. [name, maker, extra spellings]
// Longest spelling wins, so "Donruss Optic" is found before "Donruss".
export const PRODUCTS = [
  ['Panini Prizm Draft Picks', 'Panini', ['prizm draft picks', 'prizm collegiate']],
  ['Panini Prizm Black', 'Panini', ['prizm black football']],
  ['Panini Prizm', 'Panini', ['panini prizm', 'panini prism', 'prizm']],
  ['Donruss Optic', 'Panini', ['panini donruss optic', 'donruss optic', 'optic']],
  ['Donruss Elite', 'Panini', ['panini donruss elite', 'donruss elite', 'panini elite']],
  ['Donruss', 'Panini', ['panini donruss', 'donruss']],
  ['Panini Select', 'Panini', ['panini select', 'select']],
  ['Panini Mosaic', 'Panini', ['panini mosaic', 'mosaic']],
  ['Panini Contenders Optic', 'Panini', ['contenders optic']],
  ['Panini Contenders Draft Picks', 'Panini', ['contenders draft picks', 'contenders draft']],
  ['Panini Contenders', 'Panini', ['panini contenders']],
  ['Playoff Contenders', 'Playoff', ['playoff contenders', 'contenders']],
  ['Playoff Prestige', 'Playoff', ['playoff prestige']],
  ['Playoff Absolute', 'Playoff', ['playoff absolute']],
  ['National Treasures', 'Panini', ['panini national treasures', 'national treasures']],
  ['Panini Flawless', 'Panini', ['panini flawless', 'flawless']],
  ['Panini Immaculate', 'Panini', ['immaculate collection', 'panini immaculate', 'immaculate']],
  ['Panini Phoenix', 'Panini', ['panini phoenix', 'phoenix']],
  ['Panini Absolute', 'Panini', ['panini absolute', 'absolute memorabilia', 'absolute']],
  ['Panini Certified', 'Panini', ['panini certified', 'totally certified', 'leaf certified']],
  ['Panini Prestige', 'Panini', ['panini prestige', 'prestige']],
  ['Panini Spectra', 'Panini', ['panini spectra', 'spectra']],
  ['Panini Obsidian', 'Panini', ['panini obsidian', 'obsidian']],
  ['Panini Origins', 'Panini', ['panini origins', 'origins']],
  ['Panini XR', 'Panini', ['panini xr']],
  ['Panini Zenith', 'Panini', ['panini zenith', 'zenith']],
  ['Panini One', 'Panini', ['panini one']],
  ['Panini Chronicles Draft Picks', 'Panini', ['chronicles draft picks']],
  ['Panini Chronicles', 'Panini', ['panini chronicles', 'chronicles']],
  ['Panini Illusions', 'Panini', ['panini illusions', 'illusions']],
  ['Panini Luminance', 'Panini', ['panini luminance', 'luminance']],
  ['Panini Limited', 'Panini', ['panini limited']],
  ['Panini Black', 'Panini', ['panini black']],
  ['Panini Gold Standard', 'Panini', ['gold standard']],
  ['Panini Plates & Patches', 'Panini', ['plates and patches', 'plates patches']],
  ['Panini Encased', 'Panini', ['panini encased', 'encased']],
  ['Panini Impeccable', 'Panini', ['panini impeccable', 'impeccable']],
  ['Crown Royale', 'Panini', ['panini crown royale', 'crown royale']],
  ['Rookies & Stars', 'Panini', ['panini rookies and stars', 'panini rookies stars', 'rookies and stars', 'rookies stars']],
  ['Score', 'Score', ['panini score', 'score']],
  ['Score Supplemental', 'Score', ['score supplemental', 'score rookie and traded', 'score traded']],
  ['Topps Chrome', 'Topps', ['topps chrome']],
  ['Topps Cosmic Chrome', 'Topps', ['topps cosmic chrome', 'cosmic chrome']],
  ['Topps Finest', 'Topps', ['topps finest', 'finest']],
  ['Topps Stadium Club', 'Topps', ['topps stadium club', 'stadium club']],
  ['Topps Traded', 'Topps', ['topps traded']],
  ['Topps Heritage', 'Topps', ['topps heritage']],
  ['Topps Platinum', 'Topps', ['topps platinum']],
  ['Topps Gallery', 'Topps', ['topps gallery']],
  ['Topps', 'Topps', ['topps']],
  ['Bowman Chrome', 'Topps', ['bowman chrome']],
  ['Bowmans Best', 'Topps', ['bowmans best']],
  ['Bowman', 'Topps', ['bowman']],
  ['SP Authentic', 'Upper Deck', ['sp authentic']],
  ['SPx', 'Upper Deck', ['spx']],
  ['Black Diamond', 'Upper Deck', ['black diamond']],
  ['Exquisite Collection', 'Upper Deck', ['exquisite']],
  ['Upper Deck Victory', 'Upper Deck', ['upper deck victory']],
  ['Upper Deck', 'Upper Deck', ['upper deck']],
  ['Fleer Ultra', 'Fleer', ['fleer ultra']],
  ['Fleer Tradition', 'Fleer', ['fleer tradition']],
  ['Flair Showcase', 'Fleer', ['flair showcase']],
  ['Metal Universe', 'Fleer', ['metal universe']],
  ['Fleer', 'Fleer', ['fleer']],
  ['Skybox Impact', 'Skybox', ['skybox impact']],
  ['Pro Set', 'Pro Set', ['pro set']],
  ['Pacific', 'Pacific', ['pacific']],
  ['Collectors Edge', "Collector's Edge", ['collectors edge']],
  ['Action Packed', 'Action Packed', ['action packed']],
  ['Wild Card', 'Wild Card', ['wild card']],
  ['Philadelphia', 'Philadelphia Gum', ['philadelphia gum', 'philadelphia']],
  ['National Chicle', 'National Chicle', ['national chicle']],
  ['Leaf', 'Leaf', ['leaf']],
  ['Sage', 'Sage', ['sage']],
];

/**
 * Starter catalog of well-known cards. Real cards, real card numbers.
 * year | product | number | player | team on the card | flags (RC, AU) | sample price
 * The last column only seeds the demo's made-up prices. It is never used in live mode.
 */
export const KEY_CARDS = `
1957|Topps|138|Johnny Unitas|IND|RC|450
1957|Topps|119|Bart Starr|GB|RC|420
1957|Topps|151|Paul Hornung|GB|RC|170
1958|Topps|62|Jim Brown|CLE|RC|900
1962|Topps|17|Mike Ditka|CHI|RC|180
1965|Topps|122|Joe Namath|NYJ|RC|1500
1966|Philadelphia|31|Dick Butkus|CHI|RC|190
1966|Philadelphia|38|Gale Sayers|CHI|RC|200
1971|Topps|156|Terry Bradshaw|PIT|RC|190
1971|Topps|245|Joe Greene|PIT|RC|85
1972|Topps|200|Roger Staubach|DAL|RC|180
1976|Topps|148|Walter Payton|CHI|RC|230
1977|Topps|177|Steve Largent|SEA|RC|35
1978|Topps|315|Tony Dorsett|DAL|RC|38
1979|Topps|390|Earl Campbell|HOI|RC|40
1981|Topps|216|Joe Montana|SF|RC|140
1982|Topps|434|Lawrence Taylor|NYG|RC|45
1982|Topps|486|Ronnie Lott|SF|RC|28
1983|Topps|294|Marcus Allen|LV|RC|15
1984|Topps|63|John Elway|DEN|RC|55
1984|Topps|123|Dan Marino|MIA|RC|60
1984|Topps|280|Eric Dickerson|LA|RC|16
1985|Topps|251|Warren Moon|HOI|RC|18
1986|Topps|161|Jerry Rice|SF|RC|120
1986|Topps|374|Steve Young|TB|RC|28
1986|Topps|275|Reggie White|PHI|RC|24
1987|Topps|362|Jim Kelly|BUF|RC|10
1987|Topps|296|Randall Cunningham|PHI|RC|9
1988|Topps|327|Bo Jackson|LV|RC|14
1989|Score|257|Barry Sanders|DET|RC|48
1989|Score|246|Deion Sanders|ATL|RC|22
1989|Score|270|Troy Aikman|DAL|RC|18
1989|Score|18|Michael Irvin|DAL|RC|12
1989|Topps Traded|83T|Barry Sanders|DET|RC|9
1989|Topps Traded|30T|Deion Sanders|ATL|RC|7
1989|Topps Traded|70T|Troy Aikman|DAL|RC|6
1990|Score Supplemental|101T|Emmitt Smith|DAL|RC|28
1991|Topps Stadium Club|94|Brett Favre|ATL|RC|14
1991|Upper Deck|13|Brett Favre|ATL|RC|5
1991|Fleer Ultra|283|Brett Favre|ATL|RC|4
1998|Topps Chrome|165|Peyton Manning|IND|RC|75
1998|Topps|360|Peyton Manning|IND|RC|12
1998|Bowman Chrome|1|Peyton Manning|IND|RC|30
1998|SP Authentic|14|Peyton Manning|IND|RC|340|2000
1998|Playoff Contenders|87|Peyton Manning|IND|RC,AU|2600
1998|Topps Chrome|35|Randy Moss|MIN|RC|45
1998|SP Authentic|18|Randy Moss|MIN|RC|190|2000
2000|Playoff Contenders|144|Tom Brady|NE|RC,AU|9500
2000|Bowman Chrome|236|Tom Brady|NE|RC|900
2000|Bowman|236|Tom Brady|NE|RC|260
2000|SP Authentic|118|Tom Brady|NE|RC|2800|1250
2000|Score|316|Tom Brady|NE|RC|180
2000|Upper Deck|254|Tom Brady|NE|RC|240
2000|Skybox Impact|27|Tom Brady|NE|RC|130
2000|Upper Deck Victory|326|Tom Brady|NE|RC|110
2000|Fleer Tradition|352|Tom Brady|NE|RC|140
2004|Topps Chrome|166|Ben Roethlisberger|PIT|RC|38
2004|Topps Chrome|205|Eli Manning|NYG|RC|30
2005|Topps Chrome|190|Aaron Rodgers|GB|RC|150
2005|Topps|431|Aaron Rodgers|GB|RC|28
2005|Bowman Chrome|221|Aaron Rodgers|GB|RC,AU|2500|199
2005|Playoff Contenders|101|Aaron Rodgers|GB|RC,AU|1300|530
2005|SP Authentic|252|Aaron Rodgers|GB|RC,AU|2100|99
2007|Topps Chrome|TC181|Adrian Peterson|MIN|RC|24
2007|Topps Chrome|TC200|Calvin Johnson|DET|RC|26
2009|Topps Chrome|TC210|Matthew Stafford|DET|RC|30
2012|Topps Chrome|40|Russell Wilson|SEA|RC|14
2012|Panini Prizm|230|Russell Wilson|SEA|RC|18
2012|Panini Prizm|203|Andrew Luck|IND|RC|10
2016|Panini Prizm|231|Dak Prescott|DAL|RC|14
2017|Panini Prizm|269|Patrick Mahomes|KC|RC|165
2017|Donruss Optic|177|Patrick Mahomes|KC|RC|120
2017|Donruss|327|Patrick Mahomes|KC|RC|65
2017|Panini Select|103|Patrick Mahomes|KC|RC|110
2017|Panini Contenders|303|Patrick Mahomes|KC|RC,AU|3600
2018|Panini Prizm|205|Josh Allen|BUF|RC|80
2018|Panini Prizm|212|Lamar Jackson|BAL|RC|48
2018|Panini Prizm|201|Baker Mayfield|CLE|RC|9
2018|Panini Prizm|202|Saquon Barkley|NYG|RC|14
2018|Donruss Optic|154|Josh Allen|BUF|RC|58
2018|Donruss|304|Josh Allen|BUF|RC|32
2019|Panini Prizm|301|Kyler Murray|ARI|RC|7
2020|Panini Prizm|307|Joe Burrow|CIN|RC|32
2020|Panini Prizm|325|Justin Herbert|LAC|RC|18
2020|Panini Prizm|339|Tua Tagovailoa|MIA|RC|6
2020|Panini Prizm|343|Jalen Hurts|PHI|RC|22
2020|Panini Prizm|398|Justin Jefferson|MIN|RC|24
2020|Donruss Optic|151|Joe Burrow|CIN|RC|20
2020|Donruss Optic|153|Justin Herbert|LAC|RC|12
2020|Donruss|301|Joe Burrow|CIN|RC|13
2020|Donruss|303|Justin Herbert|LAC|RC|8
2021|Panini Prizm|331|Trevor Lawrence|JAX|RC|7
2021|Panini Prizm|337|Ja'Marr Chase|CIN|RC|18
2023|Panini Prizm|339|C.J. Stroud|HOU|RC|12
2024|Panini Prizm|301|Caleb Williams|CHI|RC|11
2024|Panini Prizm|347|Jayden Daniels|WAS|RC|15
`.trim().split('\n').map((l) => {
  const [year, product, number, player, team, flags, price, run] = l.split('|');
  return { year: +year, product, number, player, team, rookie: flags.includes('RC'), auto: flags.includes('AU'), sample: +price, run: +run || null };
});

/** Well-known parallels by product, from the first year given. [name, print run, sample price multiple] */
export const PARALLELS = [
  { product: 'Panini Prizm', from: 2012, list: [['Silver', null, 3.2], ['Gold', 10, 45]] },
  { product: 'Donruss Optic', from: 2016, list: [['Holo', null, 2.6], ['Gold', 10, 38]] },
  { product: 'Topps Chrome', from: 1996, list: [['Refractor', null, 4.5]] },
  { product: 'Bowman Chrome', from: 1998, list: [['Refractor', null, 4.2]] },
];
