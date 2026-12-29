// Each decade has its own film set. A year without its own rendered picture gets the empty set, with the year set in type.
const RENDERED = new Set([1939, 1942, 1960, 1961, 1962, 1964, 1965, 1966, 1967, 1968, 1969, 1971, 1972, 1973, 1975, 1976, 1977, 1978, 1979, 1980, 1981, 1982, 1983, 1984, 1985, 1986, 1987, 1989, 1990, 1991, 1992, 1993, 1994, 1995, 1996, 1997, 1998, 1999, 2000, 2001, 2002, 2003, 2004, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2021, 2022, 2023, 2024, 2025]);
const FACES = {1940: 'Limelight', 1960: 'Chango', 1970: 'Shrikhand', 1980: 'Bodoni', 1990: 'Dela', 2000: 'Fredoka', 2010: 'Poppins', 2020: 'Krona'};

export const decadeOf = year => (year < 1960 ? 1940 : Math.min(2020, Math.floor(year / 10) * 10));
export const hasPicture = year => RENDERED.has(year);
export const setName = year => (hasPicture(year) ? String(year) : `${decadeOf(year)}s`);
export const loadFace = year => document.fonts.load(`40px ${FACES[decadeOf(year)]}`).catch(() => {});

// The plaster numerals of the guessing screens exist for 1930 to 2029.
function numerals(year, folder, typed) {
  const box = document.createElement('div');
  const fallback = () => { box.classList.add('typed'); box.replaceChildren(...typed); };
  box.className = 'plaster';
  if (year < 1930 || year > 2029) fallback();
  else box.append(Object.assign(new Image(), {src: `img/${folder}/${year}.webp`, alt: String(year), draggable: false, onerror: fallback}));
  return box;
}
// Stacked for the shared screen, in one line for the phones.
export const plaster = year => numerals(year, 'year', [Object.assign(document.createElement('span'), {textContent: String(year).slice(0, -2)}), String(year).slice(-2)]);
export const plasterLine = year => numerals(year, 'line', [String(year)]);
export const titleClass = f => `f${decadeOf(f.year)}${f.title.length > 15 ? ' long' : ''}`;
