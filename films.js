// Each clip is [YouTube video id, start in seconds]. Later clips are spares, tried when an earlier one is refused.
// Clips whose YouTube title gives away the release year are left out.
// Themes are concert films or covers that do not show the film's title in the stills YouTube takes along the video.
// Their YouTube title line and poster image still may.
export const FILMS = [
  {"title": "Psycho", "year": 1960, "trailers": [["4-EwNHerlko", 15]], "themes": [["joOnPIuZG0s", 20]]},
  {"title": "Goldfinger", "year": 1964, "trailers": [["wzwPI1zJ9K0", 15]], "themes": [["0S__e0k7lAU", 20], ["zL0K_Zt3mf8", 10], ["owM30Eg0it0", 10], ["hDuazZmlx0I", 10], ["Np8bmqVEA2s", 10]]},
  {"title": "The Good, the Bad and the Ugly", "year": 1966, "trailers": [], "themes": [["enuOArEfqGo", 20], ["VIel_WmAfOY", 10], ["szaSJ9QzcbY", 10]]},
  {"title": "The Godfather", "year": 1972, "trailers": [["kTlhEX0kmL8", 15]], "themes": [["X-jdl9hcCeg", 20], ["nSCcf0v6a7s", 10]]},
  {"title": "Jaws", "year": 1975, "trailers": [], "themes": [["_70W9P-AIhQ", 20], ["q1a0vsQEA18", 10], ["vuADYcnlV9M", 10]]},
  {"title": "Rocky", "year": 1976, "trailers": [["-1tza4BxVfA", 15]], "themes": [["EFPZ30aR6pk", 20]]},
  {"title": "Star Wars", "year": 1977, "trailers": [["_J3EIFYsRVs", 15], ["icQUjNQwxgI", 15]], "themes": [["54hoKbTWon4", 20], ["we3VEI5pmqo", 20], ["fBJ2WyYP2uU", 20]]},
  {"title": "Raiders of the Lost Ark", "year": 1981, "trailers": [["1FL8Wv27W7I", 15], ["dlduVQgSf9E", 15]], "themes": [["69rrgg9F3Pg", 20], ["DudMtySnc8M", 20]]},
  {"title": "E.T.", "year": 1982, "trailers": [["wZNInG8kSiA", 15]], "themes": [["KDwf_qYDU9U", 20], ["W2Fot5Sb8DM", 20], ["KogjjztKcq0", 20]]},
  {"title": "Ghostbusters", "year": 1984, "trailers": [], "themes": [["Fe93CLbHjxQ", 20]]},
  {"title": "Back to the Future", "year": 1985, "trailers": [["FWG3Dfss3Jc", 15]], "themes": [["fGp0xHDm4h4", 20]]},
  {"title": "Top Gun", "year": 1986, "trailers": [["ArOMXELHiLw", 15]], "themes": [["IUKtLYR5Nbo", 10], ["BOKKX6CNICo", 10]]},
  {"title": "Dirty Dancing", "year": 1987, "trailers": [["n11g9VuBRgA", 15]], "themes": [["4BQLE_RrTSU", 20]]},
  {"title": "Pretty Woman", "year": 1990, "trailers": [], "themes": [["_PLq0_7k1jk", 20], ["D3a8Seh3Cp4", 20], ["3KFvoDDs0XM", 10], ["fNF8Ef-gOSY", 10]]},
  {"title": "Terminator 2", "year": 1991, "trailers": [], "themes": [["As_z-4w73vE", 10], ["6UB5vyA9kIc", 10], ["xilUnWu2-l8", 10]]},
  {"title": "Jurassic Park", "year": 1993, "trailers": [["47dbxM-aUgY", 15]], "themes": [["XqxOFP9aRIw", 20], ["vpXGxlEfiTw", 20], ["f_2Vznwdaik", 10]]},
  {"title": "The Lion King", "year": 1994, "trailers": [["lFzVJEksoDY", 15]], "themes": [["fRRtp6Z4ZPw", 20], ["0cxN9CcvHRc", 10]]},
  {"title": "Pulp Fiction", "year": 1994, "trailers": [["tGpTpVyI_OQ", 15]], "themes": [["GTTmJKbAIsE", 20], ["exKdM5PdWu8", 10]]},
  {"title": "Mission: Impossible", "year": 1996, "trailers": [], "themes": [["3OSGPUbo4Tc", 20], ["mnIyhq4oo1A", 10]]},
  {"title": "Titanic", "year": 1997, "trailers": [["2e-eXJ6HgkQ", 15]], "themes": [["m5WF5_CQqGY", 20], ["ufP_f6EeSes", 20], ["Siz-xBfIqpg", 10]]},
  {"title": "The Matrix", "year": 1999, "trailers": [["tGgCqGm_6Hs", 15], ["D4eJx-0g3Do", 15]], "themes": [["a5jeVeTvgqE", 10]]},
  {"title": "Gladiator", "year": 2000, "trailers": [["P5ieIbInFpg", 15], ["AxQajgTyLcM", 15]], "themes": [["zF1sC8vyoNA", 20], ["zuUYUt8mTsQ", 20], ["G3RDpmy69RM", 10], ["Vcb3GtiMWG0", 10]]},
  {"title": "Harry Potter and the Philosopher's Stone", "year": 2001, "trailers": [["phdwdrPs3Bo", 15], ["Q7gd91Hlch0", 15]], "themes": [["lbuvm30SSEc", 20], ["hJ8QksvUs98", 10]]},
  {"title": "The Fellowship of the Ring", "year": 2001, "trailers": [], "themes": [["f5cG_jwIENY", 20]]},
  {"title": "Pirates of the Caribbean: Black Pearl", "year": 2003, "trailers": [], "themes": [["jtGUQFky0KI", 20], ["7q7odTpVun8", 10]]},
  {"title": "Inception", "year": 2010, "trailers": [["5EiV_HXIIGs", 15]], "themes": [["myaeUVkZdNs", 20], ["uOM4RsnG6ms", 20], ["SNJGfZ_yw4M", 20], ["QfJsbJs3TjQ", 20]]},
  {"title": "Frozen", "year": 2013, "trailers": [["TbQm5doF_Uc", 15], ["-WdC4DaYIeQ", 15]], "themes": [["JYQZaztc8vg", 10]]},
  {"title": "Interstellar", "year": 2014, "trailers": [["CbLTeD-Rfug", 15]], "themes": [["vlZB2bvTbNQ", 20], ["TBcTkd91jVY", 20]]},
  {"title": "La La Land", "year": 2016, "trailers": [["9NFWyjGBNIc", 2]], "themes": []},
  {"title": "Barbie", "year": 2023, "trailers": [["oRzCR5YKWUk", 15]], "themes": [["vfT_HaGOG1I", 10]]}
];
