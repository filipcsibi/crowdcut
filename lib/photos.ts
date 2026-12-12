/**
 * Stock photography, served from Wikimedia Commons. Free licences that require
 * credit: the footer lists the authors. None of these show a CrowdCut event or
 * any of the campaigns' artists: they are generic live-music pictures, chosen
 * so no face is recognisable.
 */
const base = "https://thumb.wikimedia.org/wikipedia/commons/thumb";

export const PHOTOS = {
  /** Phones up at a concert, seen from behind */
  phones: {
    url: `${base}/9/92/DSC_6203_Concert_night_through_phone_screens_-_capturing_the_moment_one_photo_at_a_time.jpg/960px-DSC_6203_Concert_night_through_phone_screens_-_capturing_the_moment_one_photo_at_a_time.jpg`,
    author: "PattayaPatrol",
    license: "CC BY-SA 4.0",
  },
  /** Festival stage at night, portrait */
  stageTall: {
    url: `${base}/8/8f/Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_02.jpg/960px-Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_02.jpg`,
    author: "Tadeáš Bednarz",
    license: "CC BY-SA 4.0",
  },
  /** The same stage with the crowd, landscape */
  stageWide: {
    url: `${base}/c/ca/Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_01.jpg/960px-Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_01.jpg`,
    author: "Tadeáš Bednarz",
    license: "CC BY-SA 4.0",
  },
} as const;
