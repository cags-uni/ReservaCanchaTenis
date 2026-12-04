import React, { useState, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { FareRange, Court } from '@/types';
import Alert from '@/components/common/Alert';
import Button from '@/components/common/Button';
import Modal from '@/components/common/Modal';

const HOUR_LABELS: Record<number, string> = {
  7: '07:00', 8: '08:00', 9: '09:00', 10: '10:00', 11: '11:00',
  12: '12:00', 13: '13:00', 14: '14:00', 15: '15:00', 16: '16:00',
  17: '17:00', 18: '18:00', 19: '19:00', 20: '20:00', 21: '21:00', 22: '22:00',
};

const COURT_COLORS: Record<number, string> = {
  1: 'bg-blue-100 text-blue-800 border-blue-200',
  2: 'bg-purple-100 text-purple-800 border-purple-200',
};

interface FareRangeFormData {
  start_hour: number;
  end_hour: number;
  price: number;
  court_id: number | null;
}

interface ValidationError {
  field: string;
  message: string;
}

const FareRangesManager: React.FC = () => {
  const [fareRanges, setFareRanges] = useState<FareRange[]>([]);
  const [courts, setCourts] = useState<Court[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Modal states
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [editingRange, setEditingRange] = useState<FareRange | null>(null);
  const [deletingRange, setDeletingRange] = useState<FareRange | null>(null);

  // Form state
  const [formData, setFormData] = useState<FareRangeFormData>({
    start_hour: 7,
    end_hour: 9,
    price: 50,
    court_id: null,
  });
  const [formErrors, setFormErrors] = useState<ValidationError[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rangesResult, courtsResult] = await Promise.all([
        supabase.from('fare_ranges').select('*').order('start_hour'),
        supabase.from('courts').select('*').eq('is_active', true).order('id'),
      ]);

      if (rangesResult.error) throw new Error(rangesResult.error.message);
      if (courtsResult.error) throw new Error(courtsResult.error.message);

      setFareRanges(rangesResult.data || []);
      setCourts(courtsResult.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar datos');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const validateForm = useCallback((data: FareRangeFormData): ValidationError[] => {
    const errors: ValidationError[] = [];

    if (data.start_hour < 7 || data.start_hour > 21) {
      errors.push({ field: 'start_hour', message: 'La hora de inicio debe ser entre 07:00 y 21:00' });
    }
    if (data.end_hour < 8 || data.end_hour > 22) {
      errors.push({ field: 'end_hour', message: 'La hora de fin debe ser entre 08:00 y 22:00' });
    }
    if (data.start_hour >= data.end_hour) {
      errors.push({ field: 'end_hour', message: 'La hora de fin debe ser mayor a la hora de inicio' });
    }
    if (data.price <= 0) {
      errors.push({ field: 'price', message: 'El precio debe ser mayor a 0' });
    }
    if (data.price > 10000) {
      errors.push({ field: 'price', message: 'El precio máximo es S/ 10,000' });
    }

    // Check for overlapping ranges for the same court
    const hasOverlap = fareRanges.some((range) => {
      if (editingRange && range.id === editingRange.id) return false; // Skip self
      if (data.court_id !== null && range.court_id !== null && range.court_id !== data.court_id) return false;
      if (data.court_id === null && range.court_id !== null) return false;
      if (data.court_id !== null && range.court_id === null) return false;

      return (data.start_hour < range.end_hour && data.end_hour > range.start_hour);
    });

    if (hasOverlap) {
      errors.push({ field: 'start_hour', message: 'Ya existe una tarifa que abarca este horario' });
    }

    return errors;
  }, [fareRanges, editingRange]);

  const handleOpenEditModal = useCallback((range?: FareRange) => {
    if (range) {
      setEditingRange(range);
      setFormData({
        start_hour: range.start_hour,
        end_hour: range.end_hour,
        price: range.price,
        court_id: range.court_id,
      });
    } else {
      setEditingRange(null);
      setFormData({
        start_hour: 7,
        end_hour: 9,
        price: 50,
        court_id: null,
      });
    }
    setFormErrors([]);
    setIsEditModalOpen(true);
  }, []);

  const handleCloseEditModal = useCallback(() => {
    setIsEditModalOpen(false);
    setEditingRange(null);
    setFormErrors([]);
  }, []);

  const handleSave = useCallback(async () => {
    const errors = validateForm(formData);
    if (errors.length > 0) {
      setFormErrors(errors);
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingRange) {
        const { error: updateError } = await supabase
          .from('fare_ranges')
          .update({
            start_hour: formData.start_hour,
            end_hour: formData.end_hour,
            price: formData.price,
            court_id: formData.court_id,
          })
          .eq('id', editingRange.id);

        if (updateError) throw new Error(updateError.message);
        setSuccessMessage('Tarifa actualizada exitosamente');
      } else {
        const { error: insertError } = await supabase.from('fare_ranges').insert({
          start_hour: formData.start_hour,
          end_hour: formData.end_hour,
          price: formData.price,
          court_id: formData.court_id,
          is_active: true,
        });

        if (insertError) throw new Error(insertError.message);
        setSuccessMessage('Tarifa creada exitosamente');
      }

      handleCloseEditModal();
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar tarifa');
    } finally {
      setIsSubmitting(false);
    }
  }, [formData, editingRange, validateForm, handleCloseEditModal, loadData]);

  const handleOpenDeleteModal = useCallback((range: FareRange) => {
    setDeletingRange(range);
    setIsDeleteModalOpen(true);
  }, []);

  const handleCloseDeleteModal = useCallback(() => {
    setIsDeleteModalOpen(false);
    setDeletingRange(null);
  }, []);

  const handleDelete = useCallback(async () => {
    if (!deletingRange) return;

    setIsSubmitting(true);
    try {
      const { error: deleteError } = await supabase.from('fare_ranges').delete().eq('id', deletingRange.id);
      if (deleteError) throw new Error(deleteError.message);

      setSuccessMessage('Tarifa eliminada exitosamente');
      handleCloseDeleteModal();
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al eliminar tarifa');
    } finally {
      setIsSubmitting(false);
    }
  }, [deletingRange, handleCloseDeleteModal, loadData]);

  const getCourtBadge = useCallback((courtId: number | null) => {
    if (courtId === null) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800 border border-gray-200">
          Todas las canchas
        </span>
      );
    }
    const court = courts.find((c) => c.id === courtId);
    const colorClass = COURT_COLORS[courtId] || 'bg-gray-100 text-gray-800 border-gray-200';
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${colorClass}`}>
        {court?.name || `Cancha ${courtId}`}
      </span>
    );
  }, [courts]);

  const formatPrice = useCallback((price: number) => {
    return new Intl.NumberFormat('es-PE', {
      style: 'currency',
      currency: 'PEN',
      minimumFractionDigits: 2,
    }).format(price);
  }, []);

  const groupedRanges = useMemo(() => {
    const grouped: Record<string | number, FareRange[]> = { all: [] };
    courts.forEach((court) => {
      grouped[court.id] = [];
    });
    fareRanges.forEach((range) => {
      if (range.court_id === null) {
        grouped.all.push(range);
      } else if (grouped[range.court_id]) {
        grouped[range.court_id].push(range);
      }
    });
    return grouped;
  }, [fareRanges, courts]);

  const renderHourOptions = useCallback((startHour: number, isStart: boolean) => {
    const minHour = isStart ? 7 : 8;
    const maxHour = isStart ? 21 : 22;
    const selectedHour = isStart ? formData.start_hour : formData.end_hour;

    return Array.from({ length: maxHour - minHour + 1 }, (_, i) => {
      const hour = minHour + i;
      return (
        <option key={hour} value={hour}>
          {HOUR_LABELS[hour] || `${hour}:00`}
        </option>
      );
    });
  }, [formData.start_hour, formData.end_hour]);

  const sortedRanges = useMemo(() => {
    return [...fareRanges].sort((a, b) => {
      if (a.court_id === null && b.court_id !== null) return -1;
      if (a.court_id !== null && b.court_id === null) return 1;
      if (a.court_id !== b.court_id) return (a.court_id || 0) - (b.court_id || 0);
      return a.start_hour - b.start_hour;
    });
  }, [fareRanges]);

  React.useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  React.useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  return (
    <div>
      {successMessage && (
        <Alert type="success" dismissible onDismiss={() => setSuccessMessage(null)} className="mb-4">
          {successMessage}
        </Alert>
      )}

      {error && (
        <Alert type="error" dismissible onDismiss={() => setError(null)} className="mb-4">
          {error}
        </Alert>
      )}

      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Gestión de Tarifas</h2>
          <p className="text-sm text-gray-500 mt-1">Configure los precios por hora para cada turno</p>
        </div>
        <Button onClick={() => handleOpenEditModal()}>
          <svg className="w-5 h-5 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Agregar Tarifa
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div role="status" aria-label="Cargando tarifas" className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600" />
        </div>
      ) : sortedRanges.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h3 className="mt-2 text-sm font-medium text-gray-900">No hay tarifas configuradas</h3>
          <p className="mt-1 text-sm text-gray-500">Comience agregando una nueva tarifa</p>
          <div className="mt-4">
            <Button onClick={() => handleOpenEditModal()}>
              <svg className="w-5 h-5 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Agregar Tarifa
            </Button>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Turno
                </th>
                <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Horario
                </th>
                <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Cancha
                </th>
                <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Precio/Hora
                </th>
                <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {sortedRanges.map((range) => (
                <tr key={range.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <span className="text-sm font-medium text-gray-900">
                        {HOUR_LABELS[range.start_hour] || `${range.start_hour}:00`} - {HOUR_LABELS[range.end_hour] || `${range.end_hour}:00`}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <span className="text-sm text-gray-500">
                      {range.end_hour - range.start_hour} hora(s)
                    </span>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    {getCourtBadge(range.court_id)}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <span className="text-sm font-semibold text-green-700">
                      {formatPrice(range.price)}
                    </span>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleOpenEditModal(range)}
                        className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        title="Editar"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => handleOpenDeleteModal(range)}
                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Eliminar"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit/Create Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={handleCloseEditModal}
        title={editingRange ? 'Editar Tarifa' : 'Nueva Tarifa'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={handleCloseEditModal}>
              Cancelar
            </Button>
            <Button onClick={handleSave} isLoading={isSubmitting}>
              {editingRange ? 'Guardar Cambios' : 'Crear Tarifa'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="court_id" className="block text-sm font-medium text-gray-700 mb-1">
              Cancha <span className="text-gray-400">(opcional)</span>
            </label>
            <select
              id="court_id"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
              value={formData.court_id || ''}
              onChange={(e) => setFormData({ ...formData, court_id: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">Todas las canchas</option>
              {courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-500">
              Deje en blanco para aplicar a todas las canchas
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="start_hour" className="block text-sm font-medium text-gray-700 mb-1">
                Hora de Inicio
              </label>
              <select
                id="start_hour"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
                value={formData.start_hour}
                onChange={(e) => setFormData({ ...formData, start_hour: Number(e.target.value), end_hour: Math.max(Number(e.target.value) + 1, formData.end_hour) })}
              >
                {renderHourOptions(formData.start_hour, true)}
              </select>
            </div>

            <div>
              <label htmlFor="end_hour" className="block text-sm font-medium text-gray-700 mb-1">
                Hora de Fin
              </label>
              <select
                id="end_hour"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
                value={formData.end_hour}
                onChange={(e) => setFormData({ ...formData, end_hour: Number(e.target.value) })}
              >
                {renderHourOptions(formData.end_hour, false)}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="price" className="block text-sm font-medium text-gray-700 mb-1">
              Precio por Hora (S/)
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <span className="text-gray-500 sm:text-sm">S/</span>
              </div>
              <input
                type="number"
                id="price"
                min="0.01"
                max="10000"
                step="0.01"
                className="w-full pl-10 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
              />
            </div>
            {formErrors.find((e) => e.field === 'price') && (
              <p className="mt-1 text-sm text-red-600">
                {formErrors.find((e) => e.field === 'price')?.message}
              </p>
            )}
          </div>

          {formErrors.length > 0 && (
            <Alert type="error">
              <ul className="list-disc list-inside">
                {formErrors.map((error, index) => (
                  <li key={index}>{error.message}</li>
                ))}
              </ul>
            </Alert>
          )}
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={handleCloseDeleteModal}
        title="Eliminar Tarifa"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={handleCloseDeleteModal}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={handleDelete} isLoading={isSubmitting}>
              Eliminar
            </Button>
          </>
        }
      >
        <div className="text-center">
          <svg className="mx-auto h-12 w-12 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <p className="mt-4 text-gray-700">
            ¿Está seguro que desea eliminar esta tarifa?
          </p>
          {deletingRange && (
            <div className="mt-2 p-3 bg-gray-50 rounded-lg">
              <p className="text-sm font-medium text-gray-900">
                {HOUR_LABELS[deletingRange.start_hour]} - {HOUR_LABELS[deletingRange.end_hour]}
              </p>
              <p className="text-sm text-gray-500">{formatPrice(deletingRange.price)} por hora</p>
            </div>
          )}
          <p className="mt-4 text-sm text-gray-500">
            Esta acción no se puede deshacer.
          </p>
        </div>
      </Modal>
    </div>
  );
};

export default FareRangesManager;