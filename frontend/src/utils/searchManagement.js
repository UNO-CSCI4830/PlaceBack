
export function matchesSearch(item, searchTerm) {
  const query = searchTerm.trim().toLowerCase()

  return [
    item.name,
    item.location,
    item.notes,
    item.category,
  ].some((value) => (value || '').toLowerCase().includes(query))
}

export function matchesCategory(item, categoryFilter) {
  return categoryFilter === 'All' || item.category === categoryFilter
}

export function filterObjects(objects, searchTerm, categoryFilter) {
  return objects.filter(
    (item) =>
      matchesSearch(item, searchTerm) &&
      matchesCategory(item, categoryFilter)
  )
}

export function getUniqueLocations(objects) {
  return [
    ...new Set(
      objects
        .map((item) => item.location.trim())
        .filter(Boolean)
    ),
  ]
}
