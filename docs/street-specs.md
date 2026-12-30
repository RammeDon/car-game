# Street car reference notes

Each fictional build uses a production car as its mechanical starting point. The closest match prioritises engine layout and driven axles over badges and model years. The references below describe the targets used in [street.json](../src/physics/street.json). Power uses metric horsepower (PS), rounded after conversion from SAE hp where applicable. Japanese domestic ratings are used as published, including the early AE86 gross rating.

| No. | Mechanical reference | PS | N·m | kg | Drive |
| --- | --- | ---: | ---: | ---: | --- |
| 70 | [Honda Civic Type R EK9](https://www.honda.co.jp/factbook/auto/CIVIC/19970822/cv97-013.html) | 185 | 160 | 1040 | FWD |
| 71 | [Lancer Evolution IV GSR](https://www.fantasycars.com/mitsubishi/lancer-evolution/iv) | 280 | 353 | 1350 | AWD |
| 72 | [Skyline GT-R V-Spec R33](https://www.nissan-global.com/EN/HERITAGE_COLLECTION/211_skyline_gt-r_v-spec.html) | 280 | 368 | 1540 | AWD |
| 73 | [Toyota MR2 2.2 US](https://www.edmunds.com/toyota/mr2/1992/features-specs/) | 132 | 190 | 1179 | RWD |
| 74 | [MR2 GT Turbo](https://www.nengun.com/oem/toyota/mr2-sw20/mr2-september-1994-brochure) | 245 | 304 | 1260 | RWD |
| 75 | [Mustang 3.8](https://www.edmunds.com/ford/mustang/1994/coupe/st-11020/features-specs/) | 147 | 292 | 1390 | RWD |
| 76 | [Camaro Z28](https://www.edmunds.com/chevrolet/camaro/1998/coupe/st-17143/features-specs/) | 309 | 454 | 1560 | RWD |
| 77 | [Mustang Cobra R](https://www.terminator-cobra.com/2000%20SVT%20Mustang%20Cobra%20R%20Powertrain.pdf) and [curb weight](https://www.comscc.org/wp-content/uploads/2024/03/2024-COMSCC-RULE-BOOK-V1.01.pdf#page=62) | 390 | 522 | 1628 | RWD |
| 78 | [Buick GNX](https://www.ultimatecarpage.com/spec/2302/Buick-Grand-National-GNX.html) and [road test](https://www.caranddriver.com/reviews/a33502193/tested-1987-buick-gnx/) | 280 | 488 | 1600 | RWD |
| 79 | [Mustang LX 5.0](https://www.edmunds.com/ford/mustang/1991/coupe/st-5865/features-specs/) | 228 | 407 | 1251 | RWD |
| 80 | [911 Carrera RS 993](https://www.scuderiablackhorse.ch/files/Produzione993.pdf#page=3) | 300 | 355 | 1270 | RWD |
| 81 | [Audi RS2 Avant](https://www.pistonheads.com/news/ph-buying-guides/audi-rs2--ph-used-buying-guide/45512) | 315 | 410 | 1595 | AWD |
| 82 | [Clio 16S](https://fastestlaps.com/models/renault-clio-16s) | 137 | 158 | 975 | FWD |
| 83 | [Renault 5 Turbo](https://cdn.group.renault.com/ren/master/renault-classic/tools-and-services/Renault5TURBO.pdf.asset.pdf/d687c20fd2.pdf#page=8) | 160 | 210 | 970 | RWD |
| 84 | [RS200 road car](https://www.autoexpress.co.uk/ford/104872/ford-rs200-buying-guide-and-review-1985-1990) and [owner manual](https://s3cf792cad773e861.jimcontent.com/download/version/1501815917/module/12670981622/name/Ford%2520RS200_Owners_Manual.pdf#page=16) | 250 | 292 | 1180 | AWD |
| 86 | [AE86 GTV](https://www.okayama-international-circuit.jp/hashiru/pdf/whats_ae86.pdf#page=1) | 130 | 149 | 940 | RWD |
| 87 | [Skyline GT-R V-Spec II R34](https://www.nissan-global.com/EN/HERITAGE_COLLECTION/280_skyline_gt-r_v-spec_ii.html) | 280 | 392 | 1560 | AWD |
| 88 | [Supra RZ JZA80](https://www.virtuagarage.com/toyota/unordered/toyota-supra-rz-gf-jza80-alfqz/98266/) | 280 | 451 | 1510 | RWD |

## What the simulator estimates

Power curves interpolate between the two rated peaks. Turbo response, launch RPM, shift points, gear ratios, losses, weight distribution, differential lock, suspension, grip and aerodynamic coefficients are estimates. Wheel placement, track widths and rolling radii follow the existing mesh. The AWD cars have nominal torque splits and mechanical locking. The four-speed uses the shared clutch simulation. No manufacturer speed governor is simulated.

On dry asphalt the surface and street tyre multipliers together provide 1.5 times the tyre coefficient before load effects. Stock coefficients therefore start around 0.58 for older saloons and reach 0.71 for track-focused road cars. The timing figures in the garage come from the game simulation. Run `npx tsx tools/car/facts.ts` to regenerate them.

## Workshop model

The [Underground 2 tuning overview](https://nfs.place/articles/274) and [player setup guide](https://www.speedrun.com/nfsu2/guides/wtr6d) informed the category choices and controls. The simulator uses its own coefficients. Three package levels replace each other. ECU and turbo trims redistribute response across three overlapping RPM bands. Equal trims keep the base map. Front and rear downforce add drag independently. More nitrous flow gives a shorter burst for the same bottle. Nitrous increases crank torque, so wheelspin and shift interruptions still cost time.
