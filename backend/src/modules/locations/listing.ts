import { handle } from '../../dependencies';
import { getCatalog } from '../../repositories/catalogRepository';

/** GET list for a category-specific table, joined with its location. Filter with ?city= */
export const listCatalog = (key: 'hotels' | 'activities' | 'shows' | 'restaurants' | 'attractions') => handle(async (req) => {
  const cat = await getCatalog();
  return (cat[key] as { locationId: number }[]).map((r) => ({ ...r, location: cat.locations.get(r.locationId)! })).filter((r) => !req.query.city || r.location.city === req.query.city);
});
