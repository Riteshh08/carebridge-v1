const EARTH_RADIUS_METERS = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

export function formatIstDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}

export function getOfferSlaLabel(assignedAtIso: string, slaHours = 4, now = new Date()): string {
  const assignedAt = new Date(assignedAtIso).getTime();
  const deadline = assignedAt + slaHours * 3600 * 1000;
  const remainingMin = Math.round((deadline - now.getTime()) / 60000);
  if (remainingMin <= 0) return 'SLA Due Now';
  const hrs = Math.floor(remainingMin / 60);
  const mins = remainingMin % 60;
  return hrs > 0 ? `${hrs}h ${mins}m left to respond` : `${mins}m left to respond`;
}
