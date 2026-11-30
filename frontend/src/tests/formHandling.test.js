import { describe, it, expect } from 'vitest';
import { 
  createEmptyForm, 
  createEditForm, 
  updateFormField, 
  normalizeForm 
} from '../utils/formUtils.js';

describe('PlaceBack Form Handling Unit Tests', () => {

  describe('createEmptyForm()', () => {
    it('should return default empty form state with reset editing id and notice', () => {
      const result = createEmptyForm();
      
      expect(result.form).toEqual({
        name: '',
        location: '',
        notes: '',
        category: 'Other',
        emoji: '📦',
      });
      expect(result.editingId).toBeNull();
      expect(result.notice).toBe('');
    });
  });

  describe('createEditForm()', () => {
    it('should populate form fields and set editingId when given an existing item', () => {
      const mockItem = {
        id: 1711234567890,
        name: 'Wireless Mechanical Keyboard',
        location: 'Office Desk',
        notes: 'Brown switches, Bluetooth mode',
        category: 'Electronics',
        emoji: '💻',
      };

      const result = createEditForm(mockItem);
      
      expect(result.form).toEqual({
        name: 'Wireless Mechanical Keyboard',
        location: 'Office Desk',
        notes: 'Brown switches, Bluetooth mode',
        category: 'Electronics',
        emoji: '💻',
      });
      expect(result.editingId).toBe(1711234567890);
      expect(result.notice).toBe('');
    });

    it('should fallback to default emoji if item emoji is missing', () => {
      const mockItemWithoutEmoji = {
        id: 123,
        name: 'Passport',
        location: 'Safe',
        notes: '',
        category: 'Documents',
      };

      const result = createEditForm(mockItemWithoutEmoji);
      expect(result.form.emoji).toBe('📦');
    });
  });

  describe('updateFormField()', () => {
    it('should update a specific field in the form state via event target', () => {
      const initialState = { name: '', location: '', category: 'Other' };
      const mockEvent = { target: { name: 'location', value: 'Bedroom Closet top shelf' } };

      const updatedState = updateFormField(initialState, mockEvent);
      
      expect(updatedState.location).toBe('Bedroom Closet top shelf');
      expect(updatedState.name).toBe('');
      expect(updatedState.category).toBe('Other');
    });
  });

  describe('normalizeForm()', () => {
    it('should trim leading and trailing whitespace from string fields', () => {
      const dirtyForm = {
        name: '   Nintendo Switch   ',
        location: '   TV Console Shelf   ',
        notes: '   Remember extra controllers   ',
        category: 'Electronics',
        emoji: '🎮',
      };

      const cleanForm = normalizeForm(dirtyForm);
      
      expect(cleanForm.name).toBe('Nintendo Switch');
      expect(cleanForm.location).toBe('TV Console Shelf');
      expect(cleanForm.notes).toBe('Remember extra controllers');
      expect(cleanForm.category).toBe('Electronics');
      expect(cleanForm.emoji).toBe('🎮');
    });
  });

});