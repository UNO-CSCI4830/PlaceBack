export function getUniqueLocations(objects){
    return[...new Set(objects.map((item) => item.location.trim()).filter(Boolean))]
}

export function countObjectsAtLocation(objects,location) {
    return objects.filter((item) => item.location.trim() === location).length
}

export function getObjectsWithNotes(objects) {
    return objects.filter((item) => item.notes.trim())
}

export function hasNoNotes(objects) {
    return objects.every((item) => !item.notes.trim())
}
