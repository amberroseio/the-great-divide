const dayLength = 18 * 60;
const startHour = 17 + 10 / 60;

export function worldHour(seconds) {
  return (startHour + seconds / dayLength * 24) % 24;
}

export function clockLabel(seconds) {
  const minutes = Math.floor(worldHour(seconds) * 60);
  const hours = Math.floor(minutes / 60);
  return `${hours % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}
