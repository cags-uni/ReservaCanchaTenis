import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { AuditAction, UserProfile, AuditLogEntry } from '@/types';
import { formatAuditDate, getActionBadgeInfo, extractChanges, formatChangeValue } from '@/api/auditLog';
import Card from '../common/Card';
import Button from '../common/Button';
import Spinner from '../common/Spinner';
import Modal, { ModalSize } from '../common/Modal';

// ============================================
// Types
// ============================================

interface AuditLogFilters {
  actionType: AuditAction | 'all';
  userId: string | 'all';
  startDate: string;
  endDate: string;
  searchQuery: string;
}

interface SortConfig {
  field: 'created_at' | 'action' | 'user_id';
  direction: 'asc' | 'desc';
}

interface ExtendedAuditLog {
  id: number;
  reservation_id: string | null;
  user_id: string | null;
  action: AuditAction;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  reason: string | null;
  ip_address?: string | null;
  created_at: string;
  user_name?: string;
  user_email?: string | null;
}

// ============================================
// Constants
// ============================================

const PAGE_SIZE = 25;

// All possible audit action types including new ones
const ALL_ACTIONS: AuditAction[] = [
  'CREATED',
  'STATUS_CHANGED',
  'PAYMENT_STATUS_CHANGED',
  'PAYMENT_CONFIRMED',
  'PAYMENT_RECEIVED',
  'BLOCKED',
  'UNBLOCKED',
  'CANCELLED',
  'REJECTED',
  'VOUCHER_UPLOADED',
  'ROLE_CHANGED',
  'UPDATED',
];

// ============================================
// Component
// ============================================

const AuditLogViewer: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [logs, setLogs] = useState<ExtendedAuditLog[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<ExtendedAuditLog | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  const [filters, setFilters] = useState<AuditLogFilters>({
    actionType: 'all',
    userId: 'all',
    startDate: '',
    endDate: '',
    searchQuery: '',
  });

  const [sortConfig, setSortConfig] = useState<SortConfig>({
    field: 'created_at',
    direction: 'desc',
  });

  // Fetch users for filter dropdown
  const fetchUsers = useCallback(async () => {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, role, created_at, updated_at')
        .order('full_name');
      setUsers((data as UserProfile[]) || []);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  }, []);

  // Build query for fetching logs
  const buildLogsQuery = useCallback((page: number = 1) => {
    let query = supabase
      .from('reservation_audit_log')
      .select('*', { count: 'exact' });

    // Apply filters
    if (filters.actionType !== 'all') {
      query = query.eq('action', filters.actionType);
    }

    if (filters.userId !== 'all') {
      query = query.eq('user_id', filters.userId);
    }

    if (filters.startDate) {
      query = query.gte('created_at', filters.startDate);
    }

    if (filters.endDate) {
      const endDateTime = new Date(filters.endDate);
      endDateTime.setHours(23, 59, 59, 999);
      query = query.lte('created_at', endDateTime.toISOString());
    }

    // Apply sorting
    query = query.order(sortConfig.field, {
      ascending: sortConfig.direction === 'asc',
    });

    // Apply pagination
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    query = query.range(from, to);

    return query;
  }, [filters, sortConfig]);

  // Fetch audit logs
  const fetchLogs = useCallback(async (page: number = 1) => {
    setLoading(true);
    try {
      const query = buildLogsQuery(page);
      const { data, error, count } = await query;

      if (error) throw error;

      // Enrich logs with user names
      const enrichedLogs: ExtendedAuditLog[] = (data || []).map((log) => {
        return {
          id: log.id,
          reservation_id: log.reservation_id,
          user_id: log.user_id,
          action: log.action,
          old_value: log.old_value,
          new_value: log.new_value,
          reason: log.reason,
          ip_address: log.ip_address ?? undefined,
          created_at: log.created_at,
          user_name: log.user_id || 'Sistema',
          user_email: null, // UserProfile doesn't have email
        };
      });

      setLoadError(null);
      setLogs(enrichedLogs);
      setTotalCount(count || 0);
      setCurrentPage(page);
    } catch (error) {
      console.error('Error fetching audit logs:', error);
      setLoadError('No se pudieron cargar los registros de auditor\u00eda. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, [buildLogsQuery]);

  // Initial data fetch
  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    // Refetch logs when filters or pagination change
    void fetchLogs(currentPage);
  }, [currentPage, fetchLogs]);

  // Show the user's name instead of their id once the profiles are loaded
  const namedLogs = useMemo(() => {
    const names = new Map(users.map((u) => [u.id, u.full_name]));
    return logs.map((log) => ({
      ...log,
      user_name: (log.user_id && names.get(log.user_id)) || log.user_id || 'Sistema',
    }));
  }, [logs, users]);

  // Apply search filter to local data
  const filteredLogs = useMemo(() => {
    if (!filters.searchQuery) return namedLogs;

    const query = filters.searchQuery.toLowerCase();
    return namedLogs.filter((log) => {
      const searchFields = [
        log.id?.toString() || '',
        log.action || '',
        log.user_name || '',
        log.reservation_id || '',
        JSON.stringify(log.old_value || {}),
        JSON.stringify(log.new_value || {}),
        log.reason || '',
        log.ip_address || '',
      ];

      return searchFields.some((field) => field.toLowerCase().includes(query));
    });
  }, [namedLogs, filters.searchQuery]);

  // Calculate pagination info
  const totalPages = Math.ceil(totalCount / PAGE_SIZE);
  const showingStart = totalCount === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const showingEnd = Math.min(currentPage * PAGE_SIZE, totalCount);

  // Handle filter changes
  const handleFilterChange = (key: keyof AuditLogFilters, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  // Handle sorting
  const handleSort = (field: SortConfig['field']) => {
    setSortConfig((prev) => ({
      field,
      direction: prev.field === field && prev.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  // Handle row click to show details
  const handleRowClick = (log: ExtendedAuditLog) => {
    setSelectedLog(log);
    setShowDetailModal(true);
  };

  // Export to CSV
  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      // Fetch all logs for export
      let query = supabase
        .from('reservation_audit_log')
        .select('*')
        .order(sortConfig.field, { ascending: sortConfig.direction === 'asc' });

      // Apply filters to export
      if (filters.actionType !== 'all') {
        query = query.eq('action', filters.actionType);
      }
      if (filters.userId !== 'all') {
        query = query.eq('user_id', filters.userId);
      }
      if (filters.startDate) {
        query = query.gte('created_at', filters.startDate);
      }
      if (filters.endDate) {
        const endDateTime = new Date(filters.endDate);
        endDateTime.setHours(23, 59, 59, 999);
        query = query.lte('created_at', endDateTime.toISOString());
      }

      const { data, error } = await query;
      if (error) throw error;

      // Enrich data for export
      const enrichedData = (data || []).map((log) => {
        const user = users.find((u) => u.id === log.user_id);
        const changes = extractChanges(
          log.old_value as Record<string, unknown> | null,
          log.new_value as Record<string, unknown> | null
        );
        return {
          id: log.id,
          timestamp: formatAuditDate(log.created_at),
          action: log.action,
          user: user?.full_name || log.user_id || 'Sistema',
          reservation_id: log.reservation_id || '-',
          ip_address: log.ip_address || '-',
          reason: log.reason || '-',
          old_value: JSON.stringify(log.old_value || {}, null, 2),
          new_value: JSON.stringify(log.new_value || {}, null, 2),
          changes_summary: changes
            .map((c) => `${c.field}: ${String(c.oldValue)} → ${String(c.newValue)}`)
            .join('; '),
        };
      });

      // Action labels for export
      const actionLabels: Record<string, string> = {
        CREATED: 'Creado',
        STATUS_CHANGED: 'Estado Cambiado',
        PAYMENT_STATUS_CHANGED: 'Pago Actualizado',
        PAYMENT_CONFIRMED: 'Pago Confirmado',
        PAYMENT_RECEIVED: 'Pago Recibido',
        BLOCKED: 'Bloqueado',
        UNBLOCKED: 'Desbloqueado',
        CANCELLED: 'Cancelado',
        REJECTED: 'Rechazado',
        VOUCHER_UPLOADED: 'Comprobante Subido',
        ROLE_CHANGED: 'Rol Cambiado',
        UPDATED: 'Actualizado',
      };

      // Generate CSV
      const headers = [
        'ID',
        'Fecha/Hora',
        'Acción',
        'Usuario',
        'Reserva ID',
        'Dirección IP',
        'Motivo',
        'Valor Anterior',
        'Valor Nuevo',
        'Resumen de Cambios',
      ];

      const csvContent = [
        headers.join(','),
        ...enrichedData.map((row) =>
          headers
            .map((header) => {
              const key = header.toLowerCase().replace(/ /g, '_').replace(/á/g, 'a').replace(/é/g, 'e').replace(/í/g, 'i').replace(/ó/g, 'o').replace(/ú/g, 'u');
              let value: unknown = row[key as keyof typeof row];
              if (key === 'action') {
                value = actionLabels[String(value) || ''] || value;
              }
              if (value === null || value === undefined) {
                value = '';
              }
              const stringValue = String(value);
              // Escape quotes and wrap in quotes if contains comma, quotes, or newlines
              if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
                return `"${stringValue.replace(/"/g, '""')}"`;
              }
              return stringValue;
            })
            .join(',')
        ),
      ].join('\n');

      // Download file
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `audit_logs_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error('Error exporting logs:', error);
    } finally {
      setExporting(false);
    }
  }, [filters, sortConfig, users]);

  // Clear all filters
  const handleClearFilters = () => {
    setFilters({
      actionType: 'all',
      userId: 'all',
      startDate: '',
      endDate: '',
      searchQuery: '',
    });
    setCurrentPage(1);
  };

  // Get sort icon
  const getSortIcon = (field: string) => {
    if (sortConfig.field !== field) return '↕';
    return sortConfig.direction === 'asc' ? '↑' : '↓';
  };

  if (loading && logs.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Spinner size="lg" message="Cargando registros de auditoría..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Registros de Auditoría</h1>
          <p className="text-gray-500 mt-1">Historial de todas las acciones del sistema</p>
        </div>
        <Button
          variant="outline"
          onClick={handleExport}
          isLoading={exporting}
        >
          <span className="flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Exportar CSV
          </span>
        </Button>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {loadError}
        </div>
      )}

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Search */}
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Buscar
            </label>
            <div className="relative">
              <input
                type="text"
                value={filters.searchQuery}
                onChange={(e) => handleFilterChange('searchQuery', e.target.value)}
                placeholder="Buscar en registros..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors"
              />
              <svg
                className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
          </div>

          {/* Action Type Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tipo de Acción
            </label>
            <select
              value={filters.actionType}
              onChange={(e) => handleFilterChange('actionType', e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors"
            >
              <option value="all">Todas las acciones</option>
              {ALL_ACTIONS.map((action) => (
                <option key={action} value={action}>
                  {action.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, l => l.toUpperCase())}
                </option>
              ))}
            </select>
          </div>

          {/* User Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Usuario
            </label>
            <select
              value={filters.userId}
              onChange={(e) => handleFilterChange('userId', e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors"
            >
              <option value="all">Todos los usuarios</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.full_name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Range */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Desde
              </label>
              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => handleFilterChange('startDate', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Hasta
              </label>
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => handleFilterChange('endDate', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors"
              />
            </div>
          </div>
        </div>

        {/* Clear Filters */}
        {(filters.actionType !== 'all' ||
          filters.userId !== 'all' ||
          filters.startDate ||
          filters.endDate ||
          filters.searchQuery) && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <Button variant="ghost" size="sm" onClick={handleClearFilters}>
              <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              Limpiar filtros
            </Button>
          </div>
        )}
      </Card>

      {/* Results Summary */}
      <div className="flex items-center justify-between text-sm text-gray-600">
        <p>
          Mostrando {showingStart}-{showingEnd} de {totalCount} registros
        </p>
        {(filters.actionType !== 'all' ||
          filters.userId !== 'all' ||
          filters.startDate ||
          filters.endDate ||
          filters.searchQuery) && (
          <p className="text-gray-500">
            {filteredLogs.length} registros coinciden con los filtros
          </p>
        )}
      </div>

      {/* Logs Table */}
      <Card padding="none">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th
                  className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                  onClick={() => handleSort('created_at')}
                >
                  <div className="flex items-center gap-1">
                    Fecha/Hora
                    <span className="text-gray-400">{getSortIcon('created_at')}</span>
                  </div>
                </th>
                <th
                  className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                  onClick={() => handleSort('action')}
                >
                  <div className="flex items-center gap-1">
                    Acción
                    <span className="text-gray-400">{getSortIcon('action')}</span>
                  </div>
                </th>
                <th
                  className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                  onClick={() => handleSort('user_id')}
                >
                  <div className="flex items-center gap-1">
                    Usuario
                    <span className="text-gray-400">{getSortIcon('user_id')}</span>
                  </div>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Reserva
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Resumen
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8">
                    <Spinner size="md" message="Cargando..." />
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-gray-500">
                    <svg
                      className="mx-auto h-12 w-12 text-gray-400 mb-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    <p>No se encontraron registros de auditoría</p>
                    {(filters.actionType !== 'all' ||
                      filters.userId !== 'all' ||
                      filters.startDate ||
                      filters.endDate ||
                      filters.searchQuery) && (
                      <p className="text-sm mt-1">Intenta ajustar los filtros</p>
                    )}
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr
                    key={`${log.id}-${log.created_at}`}
                    onClick={() => handleRowClick(log)}
                    className="hover:bg-gray-50 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                      {formatAuditDate(log.created_at)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getActionBadgeInfo(log.action).colorClass}`}>
                        {getActionBadgeInfo(log.action).label}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="text-sm text-gray-700">{log.user_name}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                      {log.reservation_id ? (
                        <span className="font-mono text-xs bg-gray-100 px-2 py-1 rounded">
                          {log.reservation_id.slice(0, 8)}...
                        </span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600 max-w-xs truncate">
                      {log.reason || (log.old_value || log.new_value ? 'Ver detalles' : '-')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
            <div className="text-sm text-gray-600">
              Página {currentPage} de {totalPages}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Siguiente
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Detail Modal */}
      <Modal
        isOpen={showDetailModal}
        onClose={() => setShowDetailModal(false)}
        title="Detalles del Registro de Auditoría"
        size="xl"
      >
        {selectedLog && (
          <div className="space-y-6">
            {/* Header Info */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">Fecha/Hora</p>
                <p className="font-medium">{formatAuditDate(selectedLog.created_at)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">Acción</p>
                <div className="mt-1">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getActionBadgeInfo(selectedLog.action).colorClass}`}>
                  {getActionBadgeInfo(selectedLog.action).label}
                </span>
              </div>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">Usuario</p>
                <p className="font-medium">{selectedLog.user_name}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">ID de Reserva</p>
                <p className="font-mono text-sm">
                  {selectedLog.reservation_id || '-'}
                </p>
              </div>
            </div>

            {/* IP Address */}
            {selectedLog.ip_address && (
              <div className="bg-gray-50 rounded-lg px-4 py-2 inline-flex items-center gap-2">
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <span className="text-sm text-gray-600">IP: {selectedLog.ip_address}</span>
              </div>
            )}

            {/* Reason */}
            {selectedLog.reason && (
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Motivo / Razón</p>
                <p className="text-gray-700 bg-yellow-50 border border-yellow-200 p-3 rounded-lg">
                  {selectedLog.reason}
                </p>
              </div>
            )}

            {/* Changes */}
            {selectedLog.old_value || selectedLog.new_value ? (
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide mb-3">Cambios</p>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Valor Anterior */}
                  <div className="border border-red-200 rounded-lg overflow-hidden">
                    <div className="bg-red-50 px-4 py-2 border-b border-red-200">
                      <p className="text-xs font-medium text-red-700 uppercase">Valor Anterior</p>
                    </div>
                    <div className="p-4 bg-white">
                      {selectedLog.old_value ? (
                        <div className="space-y-2">
                          {extractChanges(selectedLog.old_value, null).map((change) => (
                            <div key={change.field} className="text-sm">
                              <span className="font-medium text-gray-600">{change.field}:</span>{' '}
                              <span className="text-red-600">{formatChangeValue(change.oldValue)}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-gray-400 text-sm italic">Sin valor anterior</p>
                      )}
                    </div>
                  </div>

                  {/* Valor Nuevo */}
                  <div className="border border-green-200 rounded-lg overflow-hidden">
                    <div className="bg-green-50 px-4 py-2 border-b border-green-200">
                      <p className="text-xs font-medium text-green-700 uppercase">Valor Nuevo</p>
                    </div>
                    <div className="p-4 bg-white">
                      {selectedLog.new_value ? (
                        <div className="space-y-2">
                          {extractChanges(null, selectedLog.new_value).map((change) => (
                            <div key={change.field} className="text-sm">
                              <span className="font-medium text-gray-600">{change.field}:</span>{' '}
                              <span className="text-green-600">{formatChangeValue(change.newValue)}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-gray-400 text-sm italic">Sin valor nuevo</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* JSON view for complex changes */}
            {(selectedLog.old_value || selectedLog.new_value) && (
              <details className="group">
                <summary className="cursor-pointer text-sm text-gray-500 hover:text-gray-700 flex items-center gap-2">
                  <svg className="w-4 h-4 transform group-open:rotate-90 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                  Ver datos JSON completos
                </summary>
                <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {selectedLog.old_value && (
                    <div>
                      <p className="text-xs text-gray-500 mb-1">old_value JSON</p>
                      <pre className="text-xs bg-gray-900 text-gray-100 p-4 rounded-lg overflow-x-auto max-h-60">
                        {JSON.stringify(selectedLog.old_value, null, 2)}
                      </pre>
                    </div>
                  )}
                  {selectedLog.new_value && (
                    <div>
                      <p className="text-xs text-gray-500 mb-1">new_value JSON</p>
                      <pre className="text-xs bg-gray-900 text-gray-100 p-4 rounded-lg overflow-x-auto max-h-60">
                        {JSON.stringify(selectedLog.new_value, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              </details>
            )}

            {/* Log ID */}
            <div className="pt-4 border-t border-gray-100">
              <p className="text-xs text-gray-500 uppercase tracking-wide">ID del Registro</p>
              <p className="font-mono text-xs text-gray-600">{selectedLog.id}</p>
            </div>
          </div>
        )}
        <div className="flex justify-end mt-6 pt-4 border-t border-gray-100">
          <Button variant="outline" onClick={() => setShowDetailModal(false)}>
            Cerrar
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default AuditLogViewer;