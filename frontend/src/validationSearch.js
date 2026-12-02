export function normalizeSearchQuery(search) {
  return (search || '').trim().toLowerCase()
}

export function matchesSearch(item, query) {
  const normalizedQuery = normalizeSearchQuery(query)
  if (!normalizedQuery) return true

  return [
    item.name,
    item.location,
    item.notes,
    item.category,
  ].some((value) => (value || '').toLowerCase().includes(normalizedQuery))
}

export function matchesCategory(item, categoryFilter) {
  return categoryFilter === 'All' || item.category === categoryFilter
}

export function validateObject(form) {
  if (!form || typeof form !== 'object') return false
  const name = (form.name || '').trim()
  const location = (form.location || '').trim()
  return Boolean(name && location)
}
