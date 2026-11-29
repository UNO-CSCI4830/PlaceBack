
export function getPageTitle(view, editingId) {
  if (view === 'form') {
    return editingId !== null ? 'Edit Object' : 'Add Object'
  }

  if (view === 'details') {
    return 'Object Details'
  }

  if (view === 'locations') {
    return 'My Locations'
  }

  if (view === 'reminders') {
    return 'Notes & Reminders'
  }

  return 'My Objects'
}

export function showHome(setView, setSelectedObject, setEditingId) {
  setView('home')
  setSelectedObject(null)
  setEditingId(null)
}
