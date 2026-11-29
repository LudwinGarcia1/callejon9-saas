import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, Vibration, View } from 'react-native';
import { ApiError } from '../api/client';
import type { RestaurantTable, TableStatus, WaiterCall } from '../api/types';
import { acknowledgeWaiterCall, fetchTables, fetchWaiterCalls } from '../api/waiter';
import { Banner, Button } from '../ui/components';
import { colors, radius } from '../ui/theme';
import { WAITER_CALLS_POLL_MS, callingTables, describeCall, newestFirst, takeNewCalls } from '../waiterCalls';

const STATUS_LABEL: Record<TableStatus, string> = {
  FREE: 'Libre',
  OCCUPIED: 'Ocupada',
  RESERVED: 'Reservada',
  CLEANING: 'En limpieza',
};

interface Props {
  userName: string;
  restaurantName: string | null;
  welcome: boolean;
  onSelectTable: (table: RestaurantTable) => void;
  onOpenMenu: () => void;
  onOpenNotifications: () => void;
  onLogout: () => void;
}

/** Parte 1 — consumo de datos: GET /api/v1/tables y despliegue en lista. */
export function TablesScreen({ userName, restaurantName, welcome, onSelectTable, onOpenMenu, onOpenNotifications, onLogout }: Props) {
  const [tables, setTables] = useState<RestaurantTable[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (mode: 'initial' | 'refresh') => {
    if (mode === 'refresh') setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await fetchTables();
      setTables([...data].sort((a, b) => a.number - b.number));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'No se pudieron cargar las mesas.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const { calls, attend, attendError } = useWaiterCalls();
  const calling = callingTables(calls, tables ?? []);

  const freeCount = tables?.filter((table) => table.status === 'FREE').length ?? 0;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Mesas</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {userName}
            {restaurantName ? ` · ${restaurantName}` : ''}
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onOpenMenu} hitSlop={8} style={styles.logout}>
          <Text style={styles.logoutLabel}>Menú</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onOpenNotifications} hitSlop={8} style={styles.logout}>
          <Text style={styles.logoutLabel}>Avisos</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onLogout} hitSlop={8} style={styles.logout}>
          <Text style={styles.logoutLabel}>Salir</Text>
        </Pressable>
      </View>

      {welcome ? (
        <Banner tone="success" title="Autenticación exitosa">
          Sesión iniciada como {userName}. La sesión se guarda en una cookie segura del sistema.
        </Banner>
      ) : null}

      {calls.length > 0 ? (
        // Banner envuelve su contenido en <Text>; las filas con boton necesitan View.
        <View accessibilityLiveRegion="polite" style={styles.callsBox}>
          <Text style={styles.callsTitle}>
            {calls.length === 1 ? 'Una mesa necesita al mesero' : `${calls.length} mesas necesitan al mesero`}
          </Text>
          {calls.map((call) => (
            <View key={call.tableId} style={styles.callRow}>
              <Text style={styles.callText}>{describeCall(call)}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Marcar como atendida la mesa ${call.tableNumber}`}
                onPress={() => void attend(call)}
                hitSlop={8}
                style={styles.callButton}
              >
                <Text style={styles.logoutLabel}>Atendida</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {attendError ? (
        <Banner tone="error" title="No se pudo marcar como atendida">
          {attendError}
        </Banner>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.foreground} />
          <Text style={styles.meta}>Consultando mesas en el servidor…</Text>
        </View>
      ) : error ? (
        <View style={styles.errorBox}>
          <Banner tone="error" title="Error al consultar las mesas">
            {error}
          </Banner>
          <Button label="Reintentar" variant="secondary" onPress={() => void load('initial')} />
        </View>
      ) : (
        <FlatList
          data={tables ?? []}
          keyExtractor={(table) => table.id}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load('refresh')} />}
          ListHeaderComponent={
            <Text style={styles.meta}>
              {tables?.length ?? 0} mesas · {freeCount} libres · toca una mesa libre para tomar el pedido u ocupada para agregar más
            </Text>
          }
          ListEmptyComponent={<Text style={styles.meta}>El restaurante no tiene mesas activas.</Text>}
          renderItem={({ item }) => (
            <TableCard table={item} calling={calling.get(item.id)} onPress={() => onSelectTable(item)} />
          )}
        />
      )}
    </View>
  );
}

/**
 * Llamadas al mesero pendientes del restaurante. Consulta cada
 * {@link WAITER_CALLS_POLL_MS} y vibra con cada llamada nueva; «Atendida» la
 * quita en el backend para todos los meseros, web incluida.
 */
function useWaiterCalls() {
  const [calls, setCalls] = useState<WaiterCall[]>([]);
  const [attendError, setAttendError] = useState<string | null>(null);
  const announced = useRef(new Set<string>());

  useEffect(() => {
    let active = true;
    async function poll() {
      try {
        const data = await fetchWaiterCalls();
        if (!active) return;
        if (takeNewCalls(announced.current, data).length > 0) {
          Vibration.vibrate(400);
        }
        setCalls(newestFirst(data));
      } catch {
        // Sin red se conserva la lista anterior; la siguiente consulta reintenta.
      }
    }
    void poll();
    const timer = setInterval(() => void poll(), WAITER_CALLS_POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const attend = useCallback(async (call: WaiterCall) => {
    setAttendError(null);
    setCalls((current) => current.filter((pending) => pending.tableId !== call.tableId));
    try {
      await acknowledgeWaiterCall(call.tableId);
    } catch (cause) {
      // La llamada sigue pendiente en el backend: la siguiente consulta la devuelve.
      setAttendError(cause instanceof ApiError ? cause.message : 'Revisa la conexión e inténtalo de nuevo.');
    }
  }, []);

  return { calls, attend, attendError };
}

function TableCard({ table, calling, onPress }: {
  table: RestaurantTable;
  /** Motivo del aviso pendiente de la mesa, si lo hay. */
  calling: WaiterCall['reason'] | undefined;
  onPress: () => void;
}) {
  const callLabel = calling === 'BILL' ? 'Pide la cuenta' : 'Llama al mesero';
  const free = table.status === 'FREE';
  // Una mesa ocupada se abre para agregar productos a su orden.
  const actionable = free || table.status === 'OCCUPIED';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !actionable }}
      accessibilityLabel={`Mesa ${table.number}, ${STATUS_LABEL[table.status]}${calling ? `, ${callLabel.toLowerCase()}` : ''}`}
      disabled={!actionable}
      onPress={onPress}
      style={({ pressed }) => [styles.card, !free && styles.cardBusy, calling && styles.cardCalling, pressed && styles.cardPressed]}
    >
      <Text style={styles.cardNumber}>{table.number}</Text>
      <Text style={styles.cardMeta}>{table.capacity} personas</Text>
      <View style={[styles.badge, free ? styles.badgeFree : styles.badgeBusy]}>
        <Text style={[styles.badgeText, { color: free ? colors.success : colors.mutedForeground }]}>
          {STATUS_LABEL[table.status]}
        </Text>
      </View>
      {calling ? (
        <View style={[styles.badge, styles.badgeCalling]}>
          <Text style={[styles.badgeText, { color: colors.warning }]}>{callLabel}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerText: { flex: 1 },
  title: { fontSize: 26, fontWeight: '800', color: colors.foreground },
  meta: { fontSize: 14, color: colors.mutedForeground },
  logout: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius, borderWidth: 1, borderColor: colors.border },
  logoutLabel: { fontSize: 14, fontWeight: '600', color: colors.foreground },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  errorBox: { gap: 12 },
  list: { gap: 12, paddingBottom: 24 },
  row: { gap: 12 },
  card: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius * 1.4,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 4,
  },
  cardBusy: { backgroundColor: colors.muted },
  cardPressed: { opacity: 0.8 },
  cardNumber: { fontSize: 28, fontWeight: '800', color: colors.foreground },
  cardMeta: { fontSize: 13, color: colors.mutedForeground },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, marginTop: 6 },
  badgeFree: { backgroundColor: colors.successSoft },
  badgeBusy: { backgroundColor: colors.background },
  badgeText: { fontSize: 12, fontWeight: '700' },
  badgeCalling: { backgroundColor: colors.warningSoft },
  cardCalling: { borderColor: colors.warning, borderWidth: 2 },
  callsBox: {
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors.warningSoft,
    padding: 12,
  },
  callsTitle: { fontSize: 15, fontWeight: '700', color: colors.warning },
  callRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 6 },
  callText: { flex: 1, fontSize: 14, color: colors.foreground },
  callButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors.card,
  },
});
