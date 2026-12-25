// because --why "-1"
function find(ids, wanted) {
  let lo = 0, hi = ids.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ids[mid] === wanted) return mid;
    if (ids[mid] < wanted) lo = mid + 1; else hi = mid - 1;
  }
  return -1;
}
console.log(find([3, 8, 15], 15));
