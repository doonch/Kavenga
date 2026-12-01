/**
 * Declarative Celestial-Locked Animal Silhouette Cut-Outs for all 10 Constellations.
 *
 * Pure data module (zero DOM / window / THREE imports) so headless JSC & Node test suites
 * can validate celestial anchor math, star-inside-silhouette bounds, and spherical invariance.
 *
 * Each silhouette lives on a 512x512 virtual canvas projected onto a curved spherical tangent
 * patch rigidly locked to `(centerRaDeg, centerDecDeg)` and `(upRaDeg, upDecDeg)` on the sky dome:
 *   - `parts`: closed filled subpaths (`M`, `L`, `Q`, `C`, `Z`) painted in low-contrast midnight slate
 *   - `stencils`: open/closed `destination-out` anatomical grooves that let the dark sky shine through
 */

export const CONSTELLATION_SILHOUETTES = Object.freeze({
  // 1. THE SEA TURTLE (Honu) — shell_crown (256.0, 132.8), flippers (76.1, 256.0) & (435.9, 256.0)
  the_sea_turtle: {
    id: 'the_sea_turtle',
    centerRaDeg: 110.0,
    centerDecDeg: -90.0,
    upRaDeg: 20.0,
    upDecDeg: 0.0,
    halfSpan: 0.20,
    gridN: 14,
    parts: [
      // Head & short neck above Shell Crown
      [
        ['M', 236, 114],
        ['C', 231, 90, 238, 62, 256, 58],
        ['C', 274, 62, 281, 90, 276, 114],
        ['Q', 256, 108, 236, 114],
        ['Z'],
      ],
      // Left swept hydrofoil front flipper (enclosing 76.1, 256.0)
      [
        ['M', 178, 168],
        ['C', 134, 162, 86, 194, 50, 248],
        ['C', 38, 266, 44, 280, 64, 278],
        ['C', 106, 272, 144, 244, 170, 222],
        ['Q', 171, 194, 178, 168],
        ['Z'],
      ],
      // Right swept hydrofoil front flipper (enclosing 435.9, 256.0)
      [
        ['M', 334, 168],
        ['C', 378, 162, 426, 194, 462, 248],
        ['C', 474, 266, 468, 280, 448, 278],
        ['C', 406, 272, 368, 244, 342, 222],
        ['Q', 341, 194, 334, 168],
        ['Z'],
      ],
      // Left hind paddle flipper
      [
        ['M', 198, 372],
        ['C', 174, 390, 160, 416, 168, 432],
        ['C', 176, 444, 198, 436, 214, 412],
        ['L', 222, 390],
        ['Z'],
      ],
      // Right hind paddle flipper
      [
        ['M', 314, 372],
        ['C', 338, 390, 352, 416, 344, 432],
        ['C', 336, 444, 314, 436, 298, 412],
        ['L', 290, 390],
        ['Z'],
      ],
      // Small pointed tail
      [
        ['M', 248, 404],
        ['L', 256, 430],
        ['L', 264, 404],
        ['Z'],
      ],
      // Heart-oval sea-turtle carapace (cradling Shell Crown at 256, 132.8)
      [
        ['M', 256, 120],
        ['C', 310, 120, 344, 168, 342, 240],
        ['C', 340, 314, 306, 382, 256, 398],
        ['C', 206, 382, 172, 314, 170, 240],
        ['C', 168, 168, 202, 120, 256, 120],
        ['Z'],
      ],
    ],
    stencils: [
      [
        ['M', 256, 138],
        ['C', 298, 138, 326, 178, 325, 240],
        ['C', 323, 302, 295, 360, 256, 378],
        ['C', 217, 360, 189, 302, 187, 240],
        ['C', 186, 178, 214, 138, 256, 138],
        ['Z'],
      ],
      [['M', 256, 154], ['L', 278, 176], ['L', 274, 218], ['L', 238, 218], ['L', 234, 176], ['L', 256, 154]],
      [['M', 274, 218], ['L', 276, 272], ['L', 236, 272], ['L', 238, 218]],
      [['M', 276, 272], ['L', 270, 326], ['L', 242, 326], ['L', 236, 272]],
      [['M', 256, 326], ['L', 256, 378]],
      [['M', 234, 176], ['L', 196, 192]],
      [['M', 278, 176], ['L', 316, 192]],
      [['M', 238, 218], ['L', 188, 244]],
      [['M', 274, 218], ['L', 324, 244]],
      [['M', 236, 272], ['L', 194, 304]],
      [['M', 276, 272], ['L', 318, 304]],
      [['M', 242, 326], ['L', 212, 352]],
      [['M', 270, 326], ['L', 300, 352]],
    ],
  },

  // 2. THE BULL — bulls_horn (407.2, 326.7), bulls_shoulder (281.0, 183.3), bulls_hoof (107.2, 272.6)
  the_bull: {
    id: 'the_bull',
    centerRaDeg: 4.362,
    centerDecDeg: -15.419,
    upRaDeg: 96.791,
    upDecDeg: -8.738,
    halfSpan: 0.44,
    gridN: 16,
    parts: [
      // Athletic charging bull: humped shoulder at (281, 183), lowered head with sweeping forward horn through (407, 327),
      // tucked galloping forelegs, taut flank, and kicking hind hoof right through (107, 273)
      [
        ['M', 282, 162],
        // Powerful shoulder hump sloping into thick crest of neck
        ['C', 312, 164, 336, 196, 352, 238],
        // Bull ear flicked back
        ['L', 338, 224],
        ['L', 344, 244],
        // Upper secondary horn curving up-right
        ['C', 368, 232, 396, 232, 416, 248],
        ['C', 398, 252, 380, 256, 366, 266],
        // Sweeping primary charging horn spearing through bulls_horn (407.2, 326.7) and hooking upward at tip
        ['C', 384, 286, 398, 314, 414, 326],
        ['C', 426, 334, 440, 324, 446, 310],
        ['C', 446, 330, 430, 344, 408, 340],
        ['C', 390, 336, 376, 322, 364, 306],
        // Distinct chiseled bovine face & broad squared muzzle
        ['L', 376, 346],
        ['C', 378, 358, 364, 366, 350, 360],
        ['L', 332, 340],
        // Muscular brisket & two crisp galloping forelegs
        ['C', 320, 344, 306, 340, 294, 330],
        // Front right foreleg reaching forward-down
        ['L', 324, 386],
        ['L', 312, 394],
        ['L', 278, 342],
        // Folded left foreleg tucked under chest
        ['L', 252, 378],
        ['L', 218, 366],
        ['L', 224, 352],
        ['L', 248, 358],
        ['L', 258, 324],
        // Athletic tucked waist & flank (not saggy!)
        ['C', 228, 316, 198, 298, 176, 282],
        // Lower supporting hind leg
        ['L', 148, 338],
        ['L', 132, 334],
        ['L', 154, 280],
        // Driving upper hind leg kicking straight through bulls_hoof (107.2, 272.6)
        ['L', 94, 282],
        ['L', 88, 266],
        ['L', 152, 256],
        // Muscular croup & strong topline rising into shoulder hump
        ['C', 158, 224, 176, 204, 204, 202],
        ['C', 230, 200, 248, 194, 262, 174],
        ['C', 268, 166, 274, 162, 282, 162],
        ['Z'],
      ],
      // Slender whip-curved bull tail with terminal tassel
      [
        ['M', 166, 214],
        ['C', 142, 192, 118, 178, 96, 188],
        ['C', 82, 194, 78, 208, 92, 212],
        ['C', 104, 214, 112, 200, 128, 198],
        ['C', 142, 198, 152, 210, 162, 224],
        ['Z'],
      ],
    ],
    stencils: [
      // Shoulder hump & neck muscle crease
      [['M', 322, 246], ['C', 310, 214, 292, 196, 268, 198]],
      // Athletic ribcage & hip contour
      [['M', 254, 246], ['C', 236, 274, 212, 292, 186, 288]],
      // Fierce brow & eye slit
      [['M', 350, 292], ['L', 362, 302]],
    ],
  },

  // 3. THE RAT (Kiore) — rats_nose (107.8, 244.0), rats_ear (258.6, 290.2), rats_tail (404.8, 174.8)
  the_rat: {
    id: 'the_rat',
    centerRaDeg: 44.584,
    centerDecDeg: -13.598,
    upRaDeg: 311.179,
    upDecDeg: -13.796,
    halfSpan: 0.44,
    gridN: 16,
    parts: [
      // Nimble Polynesian kiore with delicate whiskered nose at (108, 244), twin rounded rat ears at (216, 262) & (259, 290),
      // plump arched body, dainty paws, and long whip-tail curling high to (405, 175)
      [
        ['M', 98, 242],
        // Pointed Roman rodent snout enclosing rats_nose (107.8, 244.0)
        ['C', 112, 232, 142, 240, 172, 254],
        // Front rounded ear
        ['C', 182, 240, 204, 240, 212, 258],
        ['L', 224, 270],
        // Prominent main rounded kiore ear enclosing rats_ear (258.6, 290.2)
        ['C', 236, 256, 268, 258, 278, 280],
        ['C', 284, 294, 274, 308, 260, 310],
        // Plump arched rodent back & rump
        ['C', 302, 294, 344, 304, 362, 334],
        // Long tapering whip-tail sweeping gracefully up to rats_tail (404.8, 174.8)
        ['C', 380, 304, 390, 256, 396, 210],
        ['C', 400, 184, 402, 166, 408, 158],
        ['C', 414, 152, 418, 160, 414, 174],
        ['C', 408, 208, 398, 262, 382, 318],
        ['C', 376, 338, 368, 352, 356, 362],
        // Hind foot
        ['L', 338, 394],
        ['C', 330, 402, 302, 402, 298, 392],
        ['L', 324, 376],
        // Soft rounded belly
        ['C', 286, 382, 242, 376, 208, 354],
        // Two dainty forepaws reaching forward
        ['L', 176, 374],
        ['C', 164, 380, 154, 372, 162, 362],
        ['L', 188, 338],
        ['L', 158, 346],
        ['C', 148, 348, 144, 338, 154, 332],
        ['L', 180, 320],
        // Rounded cheek & chin tapering back to nose tip
        ['C', 150, 306, 124, 278, 102, 256],
        ['C', 94, 250, 92, 244, 98, 242],
        ['Z'],
      ],
    ],
    stencils: [
      // Inner ear hollow cupping rats_ear
      [['M', 246, 282], ['C', 252, 270, 268, 272, 268, 290]],
      // Haunch & shoulder creases
      [['M', 316, 328], ['C', 306, 348, 314, 366, 328, 372]],
      [['M', 214, 308], ['C', 206, 326, 208, 342, 218, 348]],
      // Eye bead
      [['M', 154, 258], ['Q', 164, 256, 168, 264]],
    ],
  },

  // 4. THE BOAR (Pua'a) — boars_tusk (236.3, 102.4), boars_spine (266.8, 256.3), boars_bristle (275.7, 409.6)
  the_boar: {
    id: 'the_boar',
    centerRaDeg: 72.537,
    centerDecDeg: 43.734,
    upRaDeg: 60.677,
    upDecDeg: -45.648,
    halfSpan: 0.44,
    gridN: 16,
    parts: [
      // Unmistakable thick-chested wild boar (pua'a) leaping upward: flat pig snout disk at top,
      // gleaming curved ivory tusks enclosing boars_tusk (236, 102), pricked boar ears, deep barrel shoulder,
      // bristled hog-mane crest through boars_spine (267, 256) & boars_bristle (276, 410), cloven trotters & curly pig tail!
      [
        // Flat upturned pig snout disk (unmistakably porcine, never reptilian!)
        ['M', 238, 66],
        ['L', 262, 70],
        ['C', 266, 82, 268, 98, 274, 114],
        // Forward-pricked wild boar ear
        ['L', 308, 116],
        ['L', 302, 134],
        ['L', 284, 140],
        // Massive thick wild-boar neck & arched bristled hog-mane (short dense hair tufts)
        ['C', 308, 162, 322, 194, 324, 228],
        ['L', 314, 234],
        ['L', 324, 256],
        ['L', 314, 264],
        ['L', 320, 290],
        ['L', 310, 298],
        // Tapering boar loin & bristled rump enclosing boars_bristle (275.7, 409.6)
        ['C', 312, 336, 306, 382, 292, 418],
        // Classic looped curly pig tail!
        ['C', 308, 426, 316, 444, 304, 454],
        ['C', 292, 462, 278, 452, 286, 440],
        ['C', 292, 432, 298, 438, 294, 444],
        ['L', 278, 428],
        // Two slender cloven-hoofed hind trotters kicking downward-left
        ['L', 234, 456],
        ['L', 222, 446],
        ['L', 252, 414],
        ['L', 198, 434],
        ['L', 190, 420],
        ['L', 236, 390],
        // Taut waist swelling into massive deep barrel boar chest (wide 165px chest!)
        ['C', 214, 354, 178, 308, 166, 252],
        // Two slender cloven-hoofed front trotters tucked in a leap
        ['L', 124, 222],
        ['L', 132, 208],
        ['L', 168, 226],
        ['L', 136, 182],
        ['L', 148, 170],
        ['L', 186, 198],
        // Heavy boar jowl & dramatic upward-curling ivory tusk right through boars_tusk (236.3, 102.4)
        ['C', 192, 166, 206, 142, 222, 124],
        ['C', 202, 118, 196, 96, 212, 82],
        ['C', 218, 96, 226, 104, 236, 104],
        ['C', 234, 88, 232, 74, 238, 66],
        ['Z'],
      ],
    ],
    stencils: [
      // Bristled dorsal hog-mane ridge groove along boars_spine -> boars_bristle
      [['M', 284, 158], ['C', 298, 224, 296, 314, 280, 396]],
      // Massive boar shoulder-shield crease
      [['M', 256, 182], ['C', 222, 198, 198, 232, 202, 274]],
      // Haunch muscle groove
      [['M', 268, 356], ['C', 250, 368, 242, 386, 246, 404]],
    ],
  },

  // 5. THE CRAB — compact 5-star W (eyes in front, carapace centered behind):
  //    crabs_right_claw (128.9, 262.1), crabs_eye (196.5, 191.1), crabs_shell (256.0, 298.1), crabs_left_eye (315.5, 191.1), crabs_left_claw (383.1, 262.1)
  the_crab: {
    id: 'the_crab',
    centerRaDeg: 119.0,
    centerDecDeg: 30.2,
    upRaDeg: 119.0,
    upDecDeg: 89.0,
    halfSpan: 0.34,
    gridN: 16,
    parts: [
      // Symmetrical Polynesian reef crab aligned to exact star anatomy:
      // Wide scalloped carapace centered on crabs_shell (256, 298),
      // two prominent front stalked eyes landing directly on crabs_eye (196.5, 191.1) and crabs_left_eye (315.5, 191.1),
      // two bold open pincer claws framing crabs_right_claw (128.9, 262.1) and crabs_left_claw (383.1, 262.1),
      // and three symmetrical pairs of jointed walking legs fanning out behind!
      [
        // Scalloped carapace body centered around crabs_shell (256, 298)
        ['M', 256, 226],
        ['C', 298, 226, 334, 246, 344, 282],
        ['C', 352, 316, 336, 352, 304, 366],
        ['C', 282, 376, 230, 376, 208, 366],
        ['C', 176, 352, 160, 316, 168, 282],
        ['C', 178, 246, 214, 226, 256, 226],
        ['Z'],
      ],
      // Left-canvas Cheliped (Crab's Right Claw) framing crabs_right_claw (128.9, 262.1)
      [
        ['M', 176, 292],
        ['C', 156, 292, 138, 282, 124, 268],
        ['C', 96, 256, 92, 228, 110, 212],
        ['C', 120, 204, 130, 212, 126, 226],
        ['L', 132, 248],
        ['L', 150, 224],
        ['C', 158, 214, 172, 220, 170, 236],
        ['C', 168, 254, 174, 268, 188, 276],
        ['Z'],
      ],
      // Right-canvas Cheliped (Crab's Left Claw) framing crabs_left_claw (383.1, 262.1)
      [
        ['M', 336, 292],
        ['C', 356, 292, 374, 282, 388, 268],
        ['C', 416, 256, 420, 228, 402, 212],
        ['C', 392, 204, 382, 212, 386, 226],
        ['L', 380, 248],
        ['L', 362, 224],
        ['C', 354, 214, 340, 220, 342, 236],
        ['C', 344, 254, 338, 268, 324, 276],
        ['Z'],
      ],
      // Two front stalked eyes landing directly on crabs_eye (196.5, 191.1) and crabs_left_eye (315.5, 191.1)
      [
        ['M', 214, 234],
        ['L', 194, 200],
        ['C', 184, 194, 186, 180, 198, 180],
        ['C', 210, 180, 212, 194, 206, 202],
        ['L', 228, 230],
        ['Z'],
      ],
      [
        ['M', 298, 234],
        ['L', 318, 200],
        ['C', 328, 194, 326, 180, 314, 180],
        ['C', 302, 180, 300, 194, 306, 202],
        ['L', 284, 230],
        ['Z'],
      ],
      // Three symmetrical pairs of jointed walking legs fanning back from lower flanks
      [['M', 168, 308], ['Q', 124, 314, 98, 342], ['L', 110, 354], ['Q', 132, 330, 170, 324], ['Z']],
      [['M', 178, 336], ['Q', 138, 352, 120, 386], ['L', 134, 394], ['Q', 150, 366, 186, 350], ['Z']],
      [['M', 196, 358], ['Q', 168, 386, 158, 420], ['L', 174, 424], ['Q', 182, 396, 208, 368], ['Z']],
      [['M', 344, 308], ['Q', 388, 314, 414, 342], ['L', 402, 354], ['Q', 380, 330, 342, 324], ['Z']],
      [['M', 334, 336], ['Q', 374, 352, 392, 386], ['L', 378, 394], ['Q', 362, 366, 326, 350], ['Z']],
      [['M', 316, 358], ['Q', 344, 386, 354, 420], ['L', 338, 424], ['Q', 330, 396, 304, 368], ['Z']],
    ],
    stencils: [
      // Scalloped carapace inner crest & shell ridges around crabs_shell (256, 298)
      [
        ['M', 256, 246],
        ['C', 288, 246, 314, 262, 322, 290],
        ['C', 328, 316, 314, 342, 288, 352],
        ['C', 268, 358, 244, 358, 224, 352],
        ['C', 198, 342, 184, 316, 190, 290],
        ['C', 198, 262, 224, 246, 256, 246],
        ['Z'],
      ],
      [['M', 216, 296], ['Q', 256, 278, 296, 296]],
      [['M', 224, 324], ['Q', 256, 312, 288, 324]],
    ],
  },

  // 6. THE HORSE — compact 5-star trapeze body + branching head/crown:
  //    horses_crown (150.2, 433.4), horses_mane (165.6, 292.3), horses_heart (183.4, 175.1), horses_flank (395.7, 153.3), horses_tail (391.4, 305.9)
  the_horse: {
    id: 'the_horse',
    centerRaDeg: 16.0,
    centerDecDeg: 55.5,
    upRaDeg: 16.0,
    upDecDeg: -34.5,
    halfSpan: 0.42,
    gridN: 16,
    parts: [
      // Classical Celestial Steed (inverted above the southern surf so his Crown skims the foam,
      // and wheeling upright around the Steadfast Peg in Act III):
      // - Equine head, poll & pricked ears at horses_crown (150.2, 433.4)
      // - Arched neck & flowing mane through horses_mane (165.6, 292.3)
      // - Deep barrel chest & heart squarely enclosing horses_heart (183.4, 175.1), with galloping forelegs above
      // - Muscular hindquarters & belly flank squarely enclosing horses_flank (395.7, 153.3), with kicking hind legs above
      // - Rounded croup & lush streaming tail through horses_tail (391.4, 305.9)
      [
        // Slim chiseled equine muzzle facing left below the poll
        ['M', 78, 424],
        ['C', 70, 418, 72, 404, 84, 400],
        // Distinct equine chin & jowl curve into throatlatch
        ['C', 100, 396, 114, 396, 124, 384],
        // Front of arched neck rising into deep chest/brisket around horses_heart (183.4, 175.1)
        ['C', 112, 344, 116, 286, 134, 236],
        ['C', 142, 206, 152, 180, 170, 166],
        // Leading galloping foreleg reaching boldly forward-up with bent knee & hoof
        ['L', 120, 132],
        ['L', 94, 154],
        ['L', 82, 142],
        ['L', 114, 110],
        ['L', 180, 148],
        // Second galloping foreleg arching up from brisket near horses_heart (183.4, 175.1)
        ['C', 194, 142, 208, 138, 222, 140],
        ['L', 198, 92],
        ['L', 176, 104],
        ['L', 168, 90],
        ['L', 204, 70],
        ['L', 238, 144],
        // Taut equine belly sweeping across trapeze bottom edge from horses_heart (183, 175) to horses_flank (396, 153)
        ['C', 284, 156, 336, 154, 376, 146],
        // Two powerful galloping hind legs kicking skyward-right from horses_flank (395.7, 153.3)
        ['L', 426, 86],
        ['L', 446, 98],
        ['L', 438, 110],
        ['L', 424, 102],
        ['L', 398, 154],
        ['L', 454, 132],
        ['L', 468, 148],
        ['L', 456, 158],
        ['L', 446, 146],
        ['L', 410, 176],
        // Muscular croup descending along rear trapeze edge to horses_tail (391.4, 305.9)
        ['C', 422, 218, 418, 266, 402, 296],
        // Lush plumed horse tail streaming right-downward through horses_tail (391.4, 305.9)
        ['C', 432, 310, 460, 334, 474, 368],
        ['C', 444, 368, 412, 352, 388, 326],
        ['C', 376, 314, 370, 304, 368, 294],
        // Smooth horizontal equine back running along trapeze top edge from horses_tail (391, 306) to horses_mane (166, 292)
        ['C', 316, 286, 240, 282, 184, 290],
        // Flowing scalloped mane locks sweeping from horses_mane (165.6, 292.3) down to poll at horses_crown (150.2, 433.4)
        ['L', 158, 302],
        ['L', 172, 314],
        ['L', 156, 332],
        ['L', 172, 346],
        ['L', 156, 366],
        ['L', 170, 382],
        ['C', 164, 400, 158, 414, 156, 424],
        // Two crisp pricked equine ears right at horses_crown (150.2, 433.4)!
        ['L', 174, 434],
        ['L', 158, 442],
        ['L', 160, 460],
        ['L', 142, 442],
        // Clean equine forehead & bridge of nose tapering to muzzle (78, 424)
        ['C', 120, 440, 96, 434, 78, 424],
        ['Z'],
      ],
    ],
    stencils: [
      // Flowing mane locks groove along the arched neck
      [['M', 156, 304], ['C', 148, 342, 148, 384, 150, 420]],
      // Chest & shoulder muscle crease framing horses_heart (183.4, 175.1)
      [['M', 184, 176], ['C', 206, 206, 212, 244, 198, 276]],
      // Hindquarter haunch crease framing horses_flank (395.7, 153.3) -> horses_tail (391.4, 305.9)
      [['M', 376, 176], ['C', 392, 212, 394, 254, 380, 286]],
      [['M', 392, 314], ['Q', 424, 334, 452, 352]],
    ],
  },

  // 7. THE FRIGATEBIRD ('Iwa) — birds_wingtip (348.2, 173.3), frigatebirds_tail (172.9, 206.7), frigatebirds_beak (163.4, 339.1)
  the_frigatebird: {
    id: 'the_frigatebird',
    centerRaDeg: 128.457,
    centerDecDeg: -66.388,
    upRaDeg: 149.398,
    upDecDeg: 22.208,
    halfSpan: 0.34,
    gridN: 16,
    parts: [
      // Iconic Polynesian 'iwa (great frigatebird) stooping downward: scissor-forked tail at (173, 207),
      // long hooked bill through (163, 339), and dramatic W-bent sea-wings reaching (348, 173)
      [
        // Deeply forked scissor tail streamers framing frigatebirds_tail (172.9, 206.7)
        ['M', 144, 114],
        ['C', 154, 146, 164, 176, 173, 200],
        ['C', 182, 176, 192, 146, 206, 116],
        ['C', 202, 156, 194, 196, 188, 232],
        // Long crooked right wing sweeping high through birds_wingtip (348.2, 173.3)
        ['L', 268, 206],
        ['L', 428, 132],
        ['C', 408, 158, 378, 180, 344, 194],
        ['L', 274, 240],
        ['L', 194, 274],
        // Sleek head & long hooked frigatebird beak spearing through frigatebirds_beak (163.4, 339.1)
        ['C', 192, 296, 182, 314, 172, 326],
        ['L', 166, 374],
        ['C', 164, 384, 152, 382, 154, 370],
        ['L', 158, 324],
        // Gular throat pouch & chest
        ['C', 146, 310, 144, 290, 154, 274],
        // Sweeping crooked left wing balancing the silhouette
        ['L', 96, 258],
        ['L', 34, 198],
        ['C', 64, 206, 94, 218, 118, 230],
        ['L', 158, 240],
        ['C', 156, 202, 150, 158, 144, 114],
        ['Z'],
      ],
    ],
    stencils: [
      [['M', 204, 250], ['L', 270, 222], ['L', 362, 170]],
      [['M', 152, 254], ['L', 102, 240], ['L', 58, 210]],
      [['M', 173, 216], ['L', 168, 298]],
    ],
  },

  // 8. THE GECKO (Mo'o) — geckos_tongue (411.6, 338.9), geckos_crest (307.4, 252.5), geckos_heart (217.2, 170.1), geckos_tail (97.8, 197.9)
  the_gecko: {
    id: 'the_gecko',
    centerRaDeg: 327.264,
    centerDecDeg: -0.347,
    upRaDeg: 57.382,
    upDecDeg: -18.835,
    halfSpan: 0.84,
    gridN: 18,
    parts: [
      // Dorsal Polynesian mo'o (gecko) clinging across the sky dome with sinuous S-spine & splayed adhesive toes
      [
        ['M', 62, 232],
        ['C', 58, 206, 78, 184, 108, 178],
        ['C', 142, 172, 172, 154, 202, 148],
        ['L', 214, 112],
        ['L', 200, 94],
        ['L', 218, 100],
        ['L', 228, 86],
        ['L', 232, 106],
        ['L', 248, 102],
        ['L', 234, 120],
        ['L', 232, 152],
        ['C', 266, 166, 298, 196, 322, 232],
        ['L', 364, 214],
        ['L', 368, 194],
        ['L', 378, 210],
        ['L', 394, 204],
        ['L', 382, 222],
        ['L', 396, 232],
        ['L', 372, 232],
        ['L', 338, 252],
        ['C', 364, 264, 390, 286, 398, 314],
        ['L', 424, 342],
        ['L', 442, 344],
        ['L', 428, 352],
        ['L', 434, 368],
        ['L', 418, 352],
        ['L', 390, 324],
        ['C', 362, 322, 334, 306, 314, 282],
        ['L', 284, 318],
        ['L', 292, 338],
        ['L', 276, 328],
        ['L', 266, 344],
        ['L', 266, 324],
        ['L', 248, 328],
        ['L', 268, 308],
        ['L', 294, 266],
        ['C', 268, 234, 242, 204, 210, 194],
        ['L', 190, 232],
        ['L', 196, 252],
        ['L', 180, 240],
        ['L', 168, 254],
        ['L', 170, 234],
        ['L', 154, 236],
        ['L', 174, 220],
        ['L', 188, 188],
        ['C', 154, 188, 122, 202, 94, 216],
        ['C', 78, 224, 66, 238, 62, 232],
        ['Z'],
      ],
    ],
    stencils: [
      [
        ['M', 96, 198],
        ['C', 144, 182, 182, 166, 218, 172],
        ['C', 256, 180, 286, 218, 312, 254],
        ['Q', 342, 286, 374, 306],
      ],
      [['M', 206, 160], ['L', 222, 172], ['L', 202, 182]],
      [['M', 258, 194], ['L', 270, 210], ['L', 248, 216]],
      [['M', 298, 238], ['L', 310, 254], ['L', 290, 260]],
    ],
  },

  // 9. THE SHARK (Mano) — sharks_jaw (89.7, 230.2), sharks_fin (257.9, 256.3), sharks_tail (422.9, 281.8)
  the_shark: {
    id: 'the_shark',
    centerRaDeg: 80.0,
    centerDecDeg: -28.913,
    upRaDeg: 354.284,
    upDecDeg: 7.701,
    halfSpan: 0.84,
    gridN: 18,
    parts: [
      [
        ['M', 48, 202],
        ['C', 96, 184, 164, 188, 222, 206],
        ['C', 242, 174, 264, 144, 290, 134],
        ['C', 282, 164, 278, 194, 286, 218],
        ['C', 324, 232, 356, 248, 382, 260],
        ['L', 396, 246],
        ['L', 402, 264],
        ['C', 426, 238, 452, 204, 476, 188],
        ['C', 468, 224, 454, 258, 440, 280],
        ['C', 450, 304, 458, 330, 454, 350],
        ['C', 434, 336, 418, 310, 404, 288],
        ['C', 368, 290, 326, 292, 282, 290],
        ['L', 268, 308],
        ['L', 254, 290],
        ['C', 238, 324, 222, 356, 198, 376],
        ['C', 194, 350, 196, 318, 188, 288],
        ['C', 148, 282, 108, 270, 76, 252],
        ['L', 108, 236],
        ['L', 66, 224],
        ['C', 52, 218, 44, 208, 48, 202],
        ['Z'],
      ],
    ],
    stencils: [
      [['M', 148, 222], ['Q', 144, 246, 150, 266]],
      [['M', 162, 224], ['Q', 158, 246, 164, 266]],
      [['M', 176, 226], ['Q', 172, 248, 178, 266]],
      [['M', 198, 236], ['C', 264, 242, 334, 258, 396, 274]],
    ],
  },

  // 10. THE WHALE (Tohora) — whales_spout (324.0, 137.2), whales_brow (189.8, 201.9), whales_fluke (210.4, 374.4)
  the_whale: {
    id: 'the_whale',
    centerRaDeg: 20.75,
    centerDecDeg: -58.674,
    upRaDeg: 312.416,
    upDecDeg: 12.664,
    halfSpan: 0.36,
    gridN: 16,
    parts: [
      [
        ['M', 306, 198],
        ['C', 322, 206, 326, 224, 308, 238],
        ['C', 292, 250, 272, 258, 256, 264],
        ['C', 284, 282, 316, 308, 332, 336],
        ['C', 322, 344, 298, 332, 274, 312],
        ['C', 256, 298, 242, 286, 232, 278],
        ['C', 222, 306, 218, 334, 220, 358],
        ['C', 252, 362, 286, 374, 306, 396],
        ['C', 282, 404, 248, 398, 222, 386],
        ['L', 210, 396],
        ['L', 198, 386],
        ['C', 172, 398, 138, 404, 114, 396],
        ['C', 134, 374, 168, 362, 198, 358],
        ['C', 184, 326, 162, 278, 164, 228],
        ['C', 166, 176, 204, 152, 256, 166],
        ['C', 278, 172, 294, 184, 306, 198],
        ['Z'],
      ],
      [
        ['M', 282, 168],
        ['C', 294, 142, 306, 114, 292, 92],
        ['C', 282, 78, 306, 70, 320, 88],
        ['C', 328, 98, 328, 112, 324, 124],
        ['C', 338, 108, 362, 104, 372, 120],
        ['C', 380, 134, 364, 148, 348, 142],
        ['C', 332, 138, 312, 152, 296, 174],
        ['Z'],
      ],
    ],
    stencils: [
      [['M', 304, 216], ['Q', 276, 224, 254, 214]],
      [['M', 292, 234], ['Q', 264, 250, 236, 254]],
      [['M', 276, 248], ['Q', 252, 262, 228, 266]],
      [['M', 188, 202], ['C', 184, 252, 196, 308, 210, 364]],
    ],
  },
});
