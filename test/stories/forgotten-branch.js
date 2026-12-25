// because --why undefined
function grade(points) {
  if (points > 90) return 'A';
  if (points > 70) return 'B';
}
console.log('Ada has', grade(40));
