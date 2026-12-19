import { Button } from '@/components/ui/button';
import { NewPrBadge } from '@/components/new-pr-badge';
import { Text } from '@/components/ui/text';
import { displayDate } from '@/lib/date';
import { getNewPrIds } from '@/lib/pr';
import {
  initializeDatabase,
  loadExerciseHistory,
  loadPreferences,
  type PersonalRecord,
  type WeightUnit,
} from '@/lib/storage';
import { THEME } from '@/lib/theme';
import { displayWeight } from '@/lib/weight';
import { SymbolView } from 'expo-symbols';
import { router, useLocalSearchParams } from 'expo-router';
import { useColorScheme } from 'nativewind';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ExerciseHistory() {
  const params = useLocalSearchParams<{ exercise?: string | string[] }>();
  const exercise = Array.isArray(params.exercise) ? params.exercise[0] : (params.exercise ?? '');
  const { colorScheme } = useColorScheme();
  const colors = THEME[colorScheme ?? 'light'];
  const [records, setRecords] = useState<PersonalRecord[]>([]);
  const [weightUnit, setWeightUnit] = useState<WeightUnit>('kg');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const newPrIds = useMemo(() => getNewPrIds(records), [records]);

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      if (!exercise) {
        setError('Exercise not found.');
        setIsLoading(false);

        return;
      }

      try {
        await initializeDatabase();

        const [history, preferences] = await Promise.all([
          loadExerciseHistory(exercise),
          loadPreferences(),
        ]);

        if (isMounted) {
          setRecords(history);
          setWeightUnit(preferences.weightUnit);
        }
      } catch {
        if (isMounted) setError('Could not load exercise history.');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    void load();

    return () => {
      isMounted = false;
    };
  }, [exercise]);

  return (
    <SafeAreaView className="bg-background flex-1">
      <View className="flex-row items-center gap-2 px-3 py-4">
        <Button accessibilityLabel="Go back" size="icon" variant="ghost" onPress={() => router.back()}>
          <SymbolView
            name={{ android: 'arrow_back', ios: 'chevron.left', web: 'arrow_back' }}
            size={20}
            tintColor={colors.foreground}
          />
        </Button>
        <View className="flex-1">
          <Text variant="large" numberOfLines={2}>
            {exercise || 'Exercise history'}
          </Text>
          {!isLoading && !error && (
            <Text variant="muted">
              {records.length} {records.length === 1 ? 'record' : 'records'}
            </Text>
          )}
        </View>
      </View>

      {isLoading ? (
        <View className="p-5">
          <Text variant="muted">Loading history…</Text>
        </View>
      ) : error ? (
        <View className="p-5">
          <Text className="text-destructive">{error}</Text>
        </View>
      ) : records.length === 0 ? (
        <View className="p-5">
          <Text variant="muted">No history found for this exercise.</Text>
        </View>
      ) : (
        <FlatList
          data={records}
          className="flex-1"
          contentContainerClassName="px-5 pb-5"
          keyExtractor={({ id }) => String(id)}
          showsVerticalScrollIndicator={false}
          renderItem={({ item: record }) => (
            <View className="border-border flex-row items-center gap-3 border-b py-4">
              <View className="flex-1 gap-1">
                <Text className="font-medium">{displayDate(record.performedOn)}</Text>
                <Text variant="muted" numberOfLines={1}>{record.workoutType}</Text>
              </View>
              <View className="items-end gap-1">
                <Text className="font-medium tabular-nums">
                  {displayWeight(record.weight, weightUnit)} {weightUnit} × {record.reps}
                </Text>
                {newPrIds.has(record.id) && <NewPrBadge />}
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}
