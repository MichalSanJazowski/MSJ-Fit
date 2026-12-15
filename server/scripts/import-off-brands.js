// „Rozgrzewka” bazy produktów: pobiera z Open Food Facts (Search-a-licious) popularne polskie marki i produkty,
// żeby były w bazie od pierwszego wyszukiwania (reszta i tak dociąga się na żądanie przy wpisaniu frazy).
//
//   npm run import:brands                      # wbudowana lista ~200 polskich marek/produktów
//   npm run import:brands -- --terms plik.txt  # własna lista (jedna fraza na linię)
//   opcje: --pages 2 (stron po 100 wyników na frazę)   --delay 1200 (ms między zapytaniami)
// Dane Open Food Facts: licencja ODbL.
import { readFile } from 'node:fs/promises';
process.env.DB_IDLE_MS ||= '1500';
const { pool } = await import('../db/pool.js');
const { searchOffAndStore } = await import('../services/off-search.js');

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); if (i < 0) return d; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const pages = Number(opt('pages', 2));
const delay = Number(opt('delay', 1200));

const BUILTIN = `melvit,sante,mlekovita,bakalland,łaciate,piątnica,zott,danone,müller,bakoma,jogobella,activia,fruvita,tymbark,hortex,kubuś,pepsi,coca-cola,fanta,sprite,cappy,
wedel,milka,prince polo,grześki,princessa,delicje,jeżyki,wawel,alpen gold,lindt,ferrero,kinder,nutella,e.wedel,solidarność,goplana,mieszko,
lay's,pringles,doritos,cheetos,crunchips,lajkonik,aksam,felix,wiejskie ziemniaczki,
winiary,knorr,kamis,prymat,appetita,pudliszki,develey,włocławek,heinz,kotlin,społem,roleski,sonko,helio,graal,lisner,
sokołów,morliny,tarczyński,krakus,indykpol,drosed,animex,pini,duda,sokołów kabanosy,
nestle,nescafe,jacobs,tchibo,lavazza,marcato,kawa,herbata lipton,irving,saga,posti,teekanne,
dr oetker,gellwe,delecta,cenos,sante płatki,nestle fitness,kellogg's,corn flakes,lubella,vitanella,bonduelle,hortex mrożonki,
bielmar,kasia,kujawski,wielkopolski,optima,olej rzepakowy,oliwa z oliwek,masło extra,ser żółty,ser mozzarella,twaróg,serek wiejski,jogurt naturalny,skyr,kefir,maślanka,
chleb razowy,bułka,tortilla,makaron,ryż,kasza gryczana,kasza jaglana,płatki owsiane,musli,granola,
mleko 2%,jajka,kurczak pierś,schab,wołowina mielona,łosoś,tuńczyk w puszce,makrela,
baton proteinowy,olimp,sfd,activlab,trec,wpc,odżywka białkowa,fitness baton,bounty,snickers,mars,twix,
pomidory,ogórek,jabłko,banan,pomarańcza,truskawki,borówki,awokado,
hummus,pasta kanapkowa,pasztet,parówki,kiełbasa,szynka,salami,
biedronka,lidl,auchan,carrefour,kaufland,żabka,top market,
pizza,pierogi,naleśniki,zupa pomidorowa,bigos,żurek,rosół,kotlet schabowy,gołąbki,
chipsy,paluszki,orzeszki,orzechy włoskie,migdały,pestki dyni,żelki,haribo,ptasie mleczko,krówki,
cola zero,red bull,tiger,oshee,żywiec zdrój,nałęczowianka,cisowianka,woda,sok pomarańczowy,piwo`
  .split(/[,\n]/).map((t) => t.trim()).filter(Boolean);

const terms = opt('terms', false) ? (await readFile(String(opt('terms', '')), 'utf8')).split('\n').map((t) => t.trim()).filter(Boolean) : [...new Set(BUILTIN)];
console.log(`Rozgrzewka bazy: ${terms.length} fraz × ${pages} str.`);
let total = 0;
for (const [i, term] of terms.entries()) {
  for (let page = 1; page <= pages; page++) {
    let n = 0;
    for (let attempt = 1; attempt <= 3; attempt++) {
      n = await searchOffAndStore(pool, term, { limit: 100, page, force: true });
      if (n > 0 || attempt === 3) break;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
    total += n;
    if (n < 30) break; // dalsze strony nie mają sensu
    await new Promise((r) => setTimeout(r, delay));
  }
  if ((i + 1) % 10 === 0 || i === terms.length - 1) console.log(`  ${i + 1}/${terms.length} fraz, zapisano/zaktualizowano ${total} produktów (ostatnia: „${term}”)`);
  await new Promise((r) => setTimeout(r, delay));
}
const { rows } = await pool.query("SELECT count(*)::int AS n, pg_size_pretty(pg_database_size(current_database())) AS size FROM products WHERE source = 'off'");
console.log(`Gotowe. Produktów OFF w bazie: ${rows[0].n}, rozmiar bazy: ${rows[0].size}.`);
await pool.end();
