export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const fmtTime = (min: number) => {
  const day = Math.floor(min / 1440), m = ((min % 1440) + 1440) % 1440, h = Math.floor(m / 60);
  return `${day > 0 ? `Day ${day + 1}, ` : ''}${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
export const duration = (min: number) => min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`;
export const clean = (name: string) => name.replaceAll(' (Demo)', '').replaceAll(' (demo film)', '');
export const activityNames = (stops: { type: string; name: string }[]) => stops.filter((s) => s.type === 'activity').map((s) => clean(s.name)).join(' + ') || 'No activities';
