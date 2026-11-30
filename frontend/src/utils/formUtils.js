export function createEmptyForm() {
    return {
      form: {
        name: '',
        location: '',
        notes: '',
        category: 'Other',
        emoji: '📦',
      },
      editingId: null,
      notice: '',
    };
  }
  
  export function createEditForm(item) {
    return {
      form: {
        name: item.name,
        location: item.location,
        notes: item.notes,
        category: item.category,
        emoji: item.emoji || '📦',
      },
      editingId: item.id,
      notice: '',
    };
  }
  
  export function updateFormField(currentForm, event) {
    const { name, value } = event.target;
    return { ...currentForm, [name]: value };
  }
  
  export function normalizeForm(form) {
    return {
      ...form,
      name: form.name.trim(),
      location: form.location.trim(),
      notes: form.notes.trim(),
    };
  }