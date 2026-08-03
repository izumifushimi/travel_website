/* ===== 数据仓库：合并全球数据(world-data.js) + 城市(data.json) ===== */
const Store = {
  raw: null,
  continents: [], countries: [], cities: [],
  continentById: {}, countryById: {},
  citiesByCountry: {}, countriesByContinent: {},

  async load() {
    // 大洲/国家来自内置 WORLD；城市来自 data.json（你只维护这个）
    this.continents = WORLD.continents;
    this.countries = WORLD.countries;

    const res = await fetch('data/data.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('无法加载 data/data.json');
    const d = await res.json();
    this.raw = d;
    this.cities = d.cities || [];

    this.continents.forEach(c => { this.continentById[c.id] = c; });
    this.countries.forEach(c => {
      this.countryById[c.id] = c;
      (this.countriesByContinent[c.continent] ||= []).push(c);
    });
    this.cities.forEach(c => { (this.citiesByCountry[c.country] ||= []).push(c); });
    return this;
  },

  citiesOfCountry(id) { return this.citiesByCountry[id] || []; },
  countriesOfContinent(id) { return this.countriesByContinent[id] || []; },
  citiesOfContinent(id) {
    return this.countriesOfContinent(id).flatMap(c => this.citiesOfCountry(c.id));
  },
  countryHasVisited(id) { return this.citiesOfCountry(id).some(c => c.visited); },
  continentHasVisited(id) { return this.citiesOfContinent(id).some(c => c.visited); },
  visitedCount() { return this.cities.filter(c => c.visited).length; },
  countryOfCity(city) { return this.countryById[city.country]; },
  continentOfCountry(country) { return this.continentById[country.continent]; }
};
