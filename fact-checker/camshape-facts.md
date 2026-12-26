# Facts about camshape for checking articles

For **camshape 0.4.5**, the released version. Update this at each release. The website's own pages say the
rest: what's free and what's in Pro, the machine table, the guide and the known issues. This file is
public: put only released, public facts in it.

## Lasers

- The output is G-code for lasers with a **grblHAL or grbl 1.1** controller in laser mode (`$32=1`). Lasers
  with other controllers, such as most galvo fiber markers and many cabinet CO2 lasers (Ruida), can't use it.
- Kinds of laser it has automatic settings for: blue diode (about 450 nm), infrared diode (1,064 nm), CO2
  (10,600 nm) and fiber (1,064 nm). It has run on a real diode laser. **CO2, fiber and any laser on
  grbl 1.1: not yet.**
- Settings are worked out from the kind of laser, its optical power, dot size and air assist, and the
  material and its thickness. They are starting points: test on scrap first.
- Operations: Laser cut / line, Laser fill engrave, Laser picture.
- **Shape it plans only cuts that go right through.** Engraving is added by hand.
- Export is blocked when the picked material is rated Never. camshape can't see what is really on the
  machine, so this only helps if the right material is picked.
- It has a framing file and a dry run with the laser off.
- The checks on the spoilboard and the finished part are for routers, not lasers.

### Laser materials and their ratings

"Aluminum" in the list means anodized only. There is no setting for bare or powder-coated aluminum, or for
any other metal.

| Material (as the app shows it) | Rating | Cut | Engrave | Why |
|---|---|---|---|---|
| PVC / vinyl | Never | no | no | Never laser PVC or vinyl: it gives off hydrogen chloride gas, which harms your lungs and corrodes the machine. |
| Faux leather (pleather) | Never | no | no | Most faux leather is PVC, which gives off hydrogen chloride gas. Don't laser it unless you know it's PU. |
| ABS | Never | no | no | Never laser ABS: it gives off hydrogen cyanide and melts. |
| Fibreglass / carbon fibre | Never | no | no | Never laser it: the resin gives off harmful fumes, and the fibres don't cut. |
| Leather (chrome-tanned) | Avoid | yes | yes | Gives off chromium compounds when burnt. Use vegetable-tanned leather if you can, with good extraction. |
| Polycarbonate (Lexan) | Avoid | no | no | Melts, yellows and catches fire instead of cutting. |
| HDPE (milk-jug plastic) | Avoid | no | no | Melts and catches fire instead of cutting. |
| Plywood | OK | yes | yes | The glue layers can stop a cut: if it won't go through, add a pass rather than slowing down. |
| Hardwood | OK | yes | yes |  |
| Softwood (pine, basswood) | OK | yes | yes | Catches fire easily: stay with the job and keep air assist on. |
| MDF | OK | yes | yes | Very smoky: run the extraction fan. |
| Cardboard | OK | yes | yes | Catches fire easily. Stay with the job. |
| Paper / card | OK | yes | yes | Catches fire easily. Stay with the job. |
| Cork | OK | yes | yes | Catches fire easily: stay with the job and keep air assist on. |
| Wool felt | OK | yes | yes | Wool felt only: polyester (craft) felt melts. Catches fire easily: stay with the job and keep air assist on. |
| Leather (vegetable-tanned) | OK | yes | yes |  |
| Acrylic (black or dark) | OK | yes | yes |  |
| Acrylic (white or light) | OK | yes | yes |  |
| Acrylic (clear or blue) | OK | yes | yes | Only a CO2 laser cuts or marks it: blue and infrared light pass straight through. To engrave it with a diode, mask it with paper or paint it first. |
| Anodised aluminium | OK | no | yes | Engraving only: the laser marks the coating, it can't cut the metal. |
| Slate / stone tile | OK | no | yes | Engraving only. |
| Something else | OK | yes | yes | Check it isn't PVC or vinyl before lasering it. Settings are worked out as for plywood. |

## Routers

- camshape is for CNC routers and lasers. It does not support metal-cutting milling machines (Haas, Tormach,
  benchtop mills) or 4- and 5-axis machines yet. Never write that it does; "mills are on the roadmap" is fine.
- Export is blocked when a cut goes too deep into the spoilboard, when a profile, pocket, drill or 3D cut
  would go into the finished part (this needs a 3D model, so not DXF or SVG), and when two tools share a number.
- Chamfers, facing, V-carves, inlays and form carving are not checked against the part.
- Automatic speeds and feeds are starting points. An air cut (every move lifted clear) is the first run of
  any new job.

## For every article

- camshape makes G-code files. It doesn't control the machine: a separate sender program does.
- It can't catch everything. Never write that it guarantees a safe or correct cut.
- The simulation plays at real speed or up to 1000x faster. Run times are estimates.
- It runs on Windows and Mac. Opens STEP, STL, 3MF, DXF, SVG and Onshape parts.
