// Post order, oldest first. Posts from the same day go by the moment they were
// published (`published_at`, from the Writing desk). A post without one goes
// before those that have it, and the id settles anything left.
// Plain JS so the tests in tools/desk-sync can import it.

const ms = (d) => d?.valueOf() ?? 0;

/** @param {any} a @param {any} b @returns {number} */
export function oldestFirst(a, b) {
  return (
    ms(a.data.date) - ms(b.data.date) ||
    ms(a.data.published_at) - ms(b.data.published_at) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}
