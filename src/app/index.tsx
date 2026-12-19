import { NewPrBadge } from '@/components/new-pr-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { displayDate, formatDateKey, isValidDateKey, parseDateKey } from '@/lib/date';
import { beatsPersonalRecord, findPreviousBest, getNewPrIds } from '@/lib/pr';
import { THEME } from '@/lib/theme';
import {
  deletePersonalRecord,
  deleteWorkoutType,
  initializeDatabase,
  insertPersonalRecord,
  insertWorkoutType,
  loadAppData,
  loadPreferences,
  type PersonalRecord,
  type WeightUnit,
  saveSelectedWorkoutType,
  saveWorkoutSetup,
  updatePersonalRecord,
} from '@/lib/storage';
import { cn } from '@/lib/utils';
import { displayWeight, weightInKilograms } from '@/lib/weight';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { SymbolView } from 'expo-symbols';
import { router, useFocusEffect } from 'expo-router';
import { useColorScheme } from 'nativewind';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Platform, Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const ROUTINES = [
  { name: 'Full body', schedule: '2–3 days per week', types: ['Full body'] },
  { name: 'Upper / Lower', schedule: '4 days per week', types: ['Upper', 'Lower'] },
  {
    name: 'Push / Pull / Legs',
    schedule: '3–6 days per week',
    types: ['Push', 'Pull', 'Legs'],
  },
  {
    name: 'Muscle groups',
    schedule: '5 days per week',
    types: ['Chest', 'Back', 'Shoulders', 'Legs', 'Arms'],
  },
  { name: 'Custom', schedule: 'Build your own split', types: [] },
] as const;

const createDraftPr = () => ({
  exercise: '',
  performedOn: formatDateKey(new Date()),
  reps: '',
  weight: '',
});

const sortPersonalRecords = (records: PersonalRecord[]) =>
  [...records].sort(
    (a, b) => b.performedOn.localeCompare(a.performedOn) || b.createdAt - a.createdAt
  );

export default function Index() {
  const { colorScheme } = useColorScheme();
  const colors = THEME[colorScheme ?? 'light'];
  const chipScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const chipOffsets = useRef(new Map<string, number>());
  const [isLoading, setIsLoading] = useState(true);
  const [isConfigured, setIsConfigured] = useState(false);
  const [isChangingRoutine, setIsChangingRoutine] = useState(false);
  const [selectedRoutine, setSelectedRoutine] = useState<string>();
  const [configuredRoutine, setConfiguredRoutine] = useState<string>();
  const [workoutTypes, setWorkoutTypes] = useState<string[]>([]);
  const [selectedType, setSelectedType] = useState('');
  const [openRecordActions, setOpenRecordActions] = useState<number>();
  const [isAddingType, setIsAddingType] = useState(false);
  const [newType, setNewType] = useState('');
  const [isLoggingPr, setIsLoggingPr] = useState(false);
  const [isSavingPr, setIsSavingPr] = useState(false);
  const [isPickingDate, setIsPickingDate] = useState(false);
  const [editingPrId, setEditingPrId] = useState<number>();
  const [draftPr, setDraftPr] = useState(createDraftPr);
  const [draftWorkoutType, setDraftWorkoutType] = useState('');
  const [personalRecords, setPersonalRecords] = useState<PersonalRecord[]>([]);
  const [weightUnit, setWeightUnit] = useState<WeightUnit>('kg');
  const [storageError, setStorageError] = useState<string>();

  const previousBest = useMemo(
    () =>
      findPreviousBest(
        personalRecords,
        draftPr.exercise,
        draftPr.performedOn,
        editingPrId
      ),
    [draftPr.exercise, draftPr.performedOn, editingPrId, personalRecords]
  );

  const newPrIds = useMemo(() => getNewPrIds(personalRecords), [personalRecords]);
  const currentWeight = Number(draftPr.weight);
  const currentReps = Number(draftPr.reps);

  const previousWeight = previousBest
    ? displayWeight(previousBest.weight, weightUnit)
    : undefined;

  const comparison =
    previousBest &&
    previousWeight !== undefined &&
    currentWeight > 0 &&
    Number.isInteger(currentReps) &&
    currentReps > 0
      ? {
          reps: currentReps - previousBest.reps,
          weight: Number((currentWeight - previousWeight).toFixed(2)),
        }
      : undefined;

  const matchesPreviousBest = comparison?.weight === 0 && comparison.reps === 0;

  const visibleRecords = personalRecords.filter(
    ({ workoutType }) => workoutType === selectedType
  );

  const recentRecords = visibleRecords.slice(0, 5);

  const canSavePr = Boolean(
    draftWorkoutType &&
    draftPr.exercise.trim() &&
    isValidDateKey(draftPr.performedOn) &&
    Number(draftPr.weight) > 0 &&
    Number.isInteger(Number(draftPr.reps)) &&
    Number(draftPr.reps) > 0
  );

  const isDraftNewPr =
    canSavePr &&
    beatsPersonalRecord(
      { reps: currentReps, weight: currentWeight },
      previousBest && previousWeight !== undefined
        ? { reps: previousBest.reps, weight: previousWeight }
        : undefined
    );

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      try {
        await initializeDatabase();
        const data = await loadAppData();

        if (!isMounted) return;

        setConfiguredRoutine(data.configuredRoutine);
        setSelectedRoutine(data.configuredRoutine);
        setWorkoutTypes(data.workoutTypes);
        setSelectedType(data.selectedType);
        setPersonalRecords(data.personalRecords);
        setWeightUnit(data.preferences.weightUnit);
        setIsConfigured(Boolean(data.configuredRoutine));
      } catch {
        if (isMounted) setStorageError('Could not load your saved data.');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    void load();

    return () => {
      isMounted = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const refreshPreferences = async () => {
        try {
          await initializeDatabase();
          const preferences = await loadPreferences();

          if (isActive) setWeightUnit(preferences.weightUnit);
        } catch {
          if (isActive) setStorageError('Could not load your preferences.');
        }
      };

      void refreshPreferences();

      return () => {
        isActive = false;
      };
    }, [])
  );

  const confirmRoutine = async () => {
    const routine = ROUTINES.find(({ name }) => name === selectedRoutine);

    if (!routine) return;

    const types = [...routine.types];
    const firstType = types[0] ?? '';

    try {
      await saveWorkoutSetup(routine.name, types, firstType);
      setWorkoutTypes(types);
      setSelectedType(firstType);
      setConfiguredRoutine(routine.name);
      setIsChangingRoutine(false);
      setIsConfigured(true);
      setStorageError(undefined);
    } catch {
      setStorageError('Could not save your workout routine.');
    }
  };

  const addWorkoutType = async () => {
    const name = newType.trim();

    if (!name || workoutTypes.some((type) => type.toLowerCase() === name.toLowerCase())) return;

    try {
      await insertWorkoutType(name, workoutTypes.length);
      setWorkoutTypes([...workoutTypes, name]);
      setSelectedType(name);
      setNewType('');
      setIsAddingType(false);
      setStorageError(undefined);
      requestAnimationFrame(() => chipScrollRef.current?.scrollToEnd({ animated: true }));
    } catch {
      setStorageError('Could not save that workout type.');
    }
  };

  const removeWorkoutType = (name: string) => {
    Alert.alert(
      `Delete ${name}?`,
      'This removes the workout from your dashboard. Existing PRs stay in History.',
      [
        { style: 'cancel', text: 'Cancel' },
        {
          style: 'destructive',
          text: 'Delete',
          onPress: async () => {
            const remainingTypes = workoutTypes.filter((type) => type !== name);

            const nextSelectedType =
              selectedType === name ? (remainingTypes[0] ?? '') : selectedType;

            try {
              await deleteWorkoutType(name, nextSelectedType);
              setWorkoutTypes(remainingTypes);
              setSelectedType(nextSelectedType);

              if (draftWorkoutType === name) setDraftWorkoutType(nextSelectedType);
              setStorageError(undefined);
            } catch {
              setStorageError('Could not delete that workout type.');
            }
          },
        },
      ]
    );
  };

  const chooseWorkoutType = async (workoutType: string) => {
    setIsAddingType(false);
    setNewType('');

    const chipOffset = chipOffsets.current.get(workoutType);

    if (chipOffset !== undefined) {
      chipScrollRef.current?.scrollTo({ animated: true, x: Math.max(0, chipOffset - 16) });
    }

    try {
      await saveSelectedWorkoutType(workoutType);
      setSelectedType(workoutType);

      if (isLoggingPr) setDraftWorkoutType(workoutType);
      setStorageError(undefined);
    } catch {
      setStorageError('Could not save your selected workout type.');
    }
  };

  const closePrForm = () => {
    setDraftPr(createDraftPr());
    setDraftWorkoutType('');
    setEditingPrId(undefined);
    setIsPickingDate(false);
    setIsLoggingPr(false);
  };

  const startNewPr = () => {
    setDraftPr(createDraftPr());
    setDraftWorkoutType(selectedType);
    setEditingPrId(undefined);
    setIsPickingDate(false);
    setIsLoggingPr(true);
  };

  const startEditingPr = (record: PersonalRecord) => {
    setDraftPr({
      exercise: record.exercise,
      performedOn: record.performedOn,
      reps: String(record.reps),
      weight: String(displayWeight(record.weight, weightUnit)),
    });
    setDraftWorkoutType(record.workoutType);
    setEditingPrId(record.id);
    setIsPickingDate(false);
    setIsLoggingPr(true);
  };

  const savePr = async () => {
    const exercise = draftPr.exercise.trim();

    if (!canSavePr || isSavingPr) return;

    setIsSavingPr(true);

    try {
      const values = {
        exercise,
        performedOn: draftPr.performedOn,
        reps: Number(draftPr.reps),
        weight: weightInKilograms(Number(draftPr.weight), weightUnit),
        workoutType: draftWorkoutType,
      };

      if (editingPrId) {
        const currentRecord = personalRecords.find(({ id }) => id === editingPrId);

        if (!currentRecord) return;

        const updatedRecord = { ...currentRecord, ...values };
        await updatePersonalRecord(updatedRecord);
        setPersonalRecords((records) =>
          sortPersonalRecords(
            records.map((record) => (record.id === editingPrId ? updatedRecord : record))
          )
        );
      } else {
        const record = await insertPersonalRecord(values);
        setPersonalRecords((records) => sortPersonalRecords([record, ...records]));
      }

      closePrForm();
      setStorageError(undefined);
    } catch {
      setStorageError('Could not save that PR.');
    } finally {
      setIsSavingPr(false);
    }
  };

  const removePr = (record: PersonalRecord) => {
    Alert.alert('Delete PR?', `${record.exercise} will be permanently removed.`, [
      { style: 'cancel', text: 'Cancel' },
      {
        style: 'destructive',
        text: 'Delete',
        onPress: async () => {
          try {
            await deletePersonalRecord(record.id);
            setPersonalRecords((records) => records.filter(({ id }) => id !== record.id));
            setStorageError(undefined);
          } catch {
            setStorageError('Could not delete that PR.');
          }
        },
      },
    ]);
  };

  if (isLoading) {
    return (
      <SafeAreaView className="bg-background flex-1">
        <View className="flex-1 items-center justify-center">
          <Text variant="h3">liftmaxxing</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!isConfigured) {
    return (
      <SafeAreaView className="bg-background flex-1">
        <View className="flex-1">
          <View className="gap-2 px-6 pt-10 pb-4">
            {isChangingRoutine && (
              <Button
                className="-ml-3 self-start"
                size="sm"
                variant="ghost"
                onPress={() => {
                  setSelectedRoutine(configuredRoutine);
                  setIsChangingRoutine(false);
                  setIsConfigured(true);
                }}>
                <Text>Cancel</Text>
              </Button>
            )}
            <Text variant="h3" className="text-3xl">How do you train?</Text>
            <Text className="text-muted-foreground leading-6">
              Choose a split. You can change it later.
            </Text>
            {storageError && <Text className="text-destructive text-sm">{storageError}</Text>}
          </View>

          <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
            <View className="px-6 pb-4">
              {ROUTINES.map((routine) => {
                const selected = selectedRoutine === routine.name;

                return (
                  <Pressable
                    key={routine.name}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    className="border-border flex-row items-center gap-4 border-b py-5 active:opacity-60"
                    onPress={() => setSelectedRoutine(routine.name)}>
                    <View className="flex-1 gap-1">
                      <Text className="text-lg font-medium">{routine.name}</Text>
                      <Text variant="muted">{routine.schedule}</Text>
                      {routine.name === 'Muscle groups' && (
                        <Text variant="muted">{routine.types.join(' · ')}</Text>
                      )}
                    </View>
                    <View
                      className={cn(
                        'h-5 w-5 rounded-full border border-input',
                        selected && 'border-primary border-[6px]'
                      )}
                    />
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View className="px-6 py-4">
            <Button disabled={!selectedRoutine} size="lg" onPress={confirmRoutine}>
              <Text>Continue</Text>
            </Button>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="bg-background flex-1">
      <Animated.View entering={FadeIn.duration(200)} style={{ flex: 1 }}>
        <View className="gap-4 px-5 pt-5 pb-4">
            <View className="flex-row items-start justify-between gap-4">
              <View className="flex-1 gap-1">
                <Text variant="h3">liftmaxxing</Text>
                <Pressable
                  accessibilityHint="Opens workout split selection"
                  accessibilityLabel={`Current split: ${configuredRoutine}`}
                  accessibilityRole="button"
                  className="flex-row items-center self-start gap-1.5 py-1 pr-2"
                  hitSlop={8}
                  onPress={() => {
                    closePrForm();
                    setIsChangingRoutine(true);
                    setIsConfigured(false);
                  }}>
                  <Text className="text-muted-foreground text-sm">{configuredRoutine}</Text>
                  <SymbolView
                    name={{ android: 'edit', ios: 'pencil', web: 'edit' }}
                    size={14}
                    tintColor={colors.mutedForeground}
                  />
                </Pressable>
                {storageError && <Text className="text-destructive text-sm">{storageError}</Text>}
              </View>
              <View className="flex-row items-center">
                <Button
                  accessibilityLabel="Open PR history"
                  size="icon"
                  variant="ghost"
                  onPress={() => router.push('/history')}>
                  <SymbolView
                    name={{ android: 'history', ios: 'clock.arrow.circlepath', web: 'history' }}
                    size={20}
                    tintColor={colors.mutedForeground}
                  />
                </Button>
                <Button
                  accessibilityLabel="Open settings"
                  size="icon"
                  variant="ghost"
                  onPress={() => router.push('/settings')}>
                  <SymbolView
                    name={{ android: 'settings', ios: 'gearshape', web: 'settings' }}
                    size={20}
                    tintColor={colors.mutedForeground}
                  />
                </Button>
              </View>
            </View>

            <View className="gap-3">
              <View className="border-border flex-row items-center gap-2 border-b">
                <ScrollView
                  ref={chipScrollRef}
                  className="shrink grow-0"
                  horizontal
                  showsHorizontalScrollIndicator={false}>
                  <View className="flex-row gap-2">
                    {workoutTypes.map((type) => {
                      const isSelected = (isLoggingPr ? draftWorkoutType : selectedType) === type;

                      return (
                        <Pressable
                          key={type}
                          accessibilityRole="tab"
                          accessibilityState={{ selected: isSelected }}
                          onLayout={({ nativeEvent }) => {
                            chipOffsets.current.set(type, nativeEvent.layout.x);
                          }}
                          className={cn(
                            'min-h-11 justify-center border-b-2 border-transparent px-3',
                            isSelected && 'border-primary'
                          )}
                          onPress={() => void chooseWorkoutType(type)}>
                          <Text className={cn('text-sm font-medium', isSelected && 'text-primary')}>
                            {type}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>
                <Button
                  accessibilityLabel={isAddingType ? 'Cancel' : workoutTypes.length ? 'Manage workouts' : 'Add workout'}
                  size={workoutTypes.length ? 'icon' : 'sm'}
                  variant="ghost"
                  onPress={() => {
                    setIsAddingType((isAdding) => !isAdding);
                    setNewType('');
                  }}>
                  {workoutTypes.length ? (
                    <SymbolView
                      name={isAddingType
                        ? { android: 'close', ios: 'xmark', web: 'close' }
                        : { android: 'add', ios: 'plus', web: 'add' }}
                      size={22}
                      tintColor={colors.foreground}
                    />
                  ) : (
                    <Text>{isAddingType ? 'Cancel' : '+ Add workout'}</Text>
                  )}
                </Button>
              </View>

              {isAddingType && (
                <View className="gap-2">
                  <View className="flex-row items-center gap-2">
                    <Input
                      autoFocus
                      className="flex-1"
                      placeholder="Workout name"
                      returnKeyType="done"
                      value={newType}
                      onChangeText={setNewType}
                      onSubmitEditing={addWorkoutType}
                    />
                    <Button disabled={!newType.trim()} onPress={addWorkoutType}>
                      <Text>Add</Text>
                    </Button>
                  </View>
                  {selectedType && (
                    <Button
                      className="self-start"
                      size="sm"
                      variant="ghost"
                      onPress={() => removeWorkoutType(selectedType)}>
                      <Text className="text-destructive">Delete {selectedType}</Text>
                    </Button>
                  )}
                </View>
              )}
            </View>
        </View>

        <ScrollView
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View className="grow px-5 py-4">
            {isLoggingPr ? (
              <Animated.View entering={FadeInDown.duration(200)}>
                <View className="gap-5">
                  <View className="flex-row items-center justify-between">
                    <View className="gap-1">
                      <View className="flex-row items-center gap-2">
                        <Text variant="large">{editingPrId ? 'Edit PR' : 'Log a PR'}</Text>
                        {isDraftNewPr && <NewPrBadge />}
                      </View>
                      <Text variant="muted">
                        {draftWorkoutType || 'Add a workout type above first'}
                      </Text>
                    </View>
                    <Button size="sm" variant="ghost" onPress={closePrForm}>
                      <Text>Cancel</Text>
                    </Button>
                  </View>

                  <View className="gap-1.5">
                    <Text className="text-sm font-medium">Exercise</Text>
                    <Input
                      autoFocus
                      placeholder="e.g. Bench press"
                      value={draftPr.exercise}
                      onChangeText={(exercise) => setDraftPr((pr) => ({ ...pr, exercise }))}
                    />
                  </View>

                  <View className="flex-row gap-3">
                    <View className="flex-1 gap-1.5">
                      <Text className="text-sm font-medium">Weight ({weightUnit})</Text>
                      <Input
                        keyboardType="decimal-pad"
                        placeholder={weightUnit === 'lb' ? '225' : '100'}
                        value={draftPr.weight}
                        onChangeText={(weight) => setDraftPr((pr) => ({ ...pr, weight }))}
                      />
                    </View>
                    <View className="flex-1 gap-1.5">
                      <Text className="text-sm font-medium">Reps</Text>
                      <Input
                        keyboardType="number-pad"
                        placeholder="5"
                        value={draftPr.reps}
                        onChangeText={(reps) => setDraftPr((pr) => ({ ...pr, reps }))}
                      />
                    </View>
                  </View>

                  {previousBest && previousWeight !== undefined && (
                    <View className="bg-muted gap-1 rounded-lg px-4 py-3">
                      <View className="flex-row items-center justify-between gap-3">
                        <Text className="text-sm font-medium">Previous best</Text>
                        <Text className="text-sm font-semibold">
                          {previousWeight} {weightUnit} × {previousBest.reps}
                        </Text>
                      </View>
                      {comparison && (
                        matchesPreviousBest ? (
                          <Text className="text-sm font-semibold">Matches best</Text>
                        ) : (
                          <Text variant="muted">
                            Weight {comparison.weight > 0 ? '+' : ''}{comparison.weight}{' '}
                            {weightUnit}
                            {' · '}Reps {comparison.reps > 0 ? '+' : ''}{comparison.reps}
                          </Text>
                        )
                      )}
                    </View>
                  )}

                  <View className="gap-1.5">
                    <Text className="text-sm font-medium">Date</Text>
                    {Platform.OS === 'ios' ? (
                      <View className="border-input bg-background min-h-11 justify-center rounded-lg border px-3">
                        <DateTimePicker
                          display="compact"
                          maximumDate={new Date()}
                          mode="date"
                          value={parseDateKey(draftPr.performedOn)}
                          onValueChange={(_, date) =>
                            setDraftPr((pr) => ({ ...pr, performedOn: formatDateKey(date) }))
                          }
                        />
                      </View>
                    ) : Platform.OS === 'android' ? (
                      <>
                        <Pressable
                          accessibilityLabel={`PR date: ${displayDate(draftPr.performedOn)}`}
                          accessibilityRole="button"
                          className="border-input bg-background min-h-11 flex-row items-center justify-between rounded-lg border px-3"
                          onPress={() => setIsPickingDate(true)}>
                          <Text>{displayDate(draftPr.performedOn)}</Text>
                          <SymbolView
                            name={{
                              android: 'calendar_month',
                              ios: 'calendar',
                              web: 'calendar_month',
                            }}
                            size={18}
                            tintColor={colors.mutedForeground}
                          />
                        </Pressable>
                        {isPickingDate && (
                          <DateTimePicker
                            maximumDate={new Date()}
                            mode="date"
                            presentation="dialog"
                            value={parseDateKey(draftPr.performedOn)}
                            onDismiss={() => setIsPickingDate(false)}
                            onValueChange={(_, date) => {
                              setDraftPr((pr) => ({ ...pr, performedOn: formatDateKey(date) }));
                              setIsPickingDate(false);
                            }}
                          />
                        )}
                      </>
                    ) : (
                      <Input
                        placeholder="YYYY-MM-DD"
                        value={draftPr.performedOn}
                        onChangeText={(performedOn) =>
                          setDraftPr((pr) => ({ ...pr, performedOn }))
                        }
                      />
                    )}
                  </View>
                </View>
              </Animated.View>
            ) : visibleRecords.length === 0 ? (
              <View className="flex-1 items-center justify-center gap-4 pb-16">
                <Text variant="large">{selectedType ? 'No lifts logged' : 'No workouts yet'}</Text>
                {selectedType && (
                  <Button size="lg" onPress={startNewPr}>
                    <Text>Log a PR</Text>
                  </Button>
                )}
              </View>
            ) : (
              <View>
                <Text variant="large">Recent lifts</Text>
                {recentRecords.map((record) => (
                  <View key={record.id} className="border-border border-b py-4">
                    <View className="flex-row items-center">
                      <Pressable
                        accessibilityHint="Opens exercise history"
                        accessibilityLabel={`${record.exercise} history`}
                        accessibilityRole="button"
                        className="min-w-0 flex-1"
                        hitSlop={8}
                        onPress={() =>
                          router.push({
                            pathname: '/exercise/[exercise]',
                            params: { exercise: record.exercise },
                          })
                        }>
                        <Text className="font-semibold" numberOfLines={2}>
                          {record.exercise}
                        </Text>
                        <Text variant="muted">{displayDate(record.performedOn)}</Text>
                      </Pressable>
                      <View className="items-end gap-1">
                        <Text className="font-semibold tabular-nums">
                          {displayWeight(record.weight, weightUnit)} {weightUnit} × {record.reps}
                        </Text>
                        {newPrIds.has(record.id) && <NewPrBadge />}
                      </View>
                      <Button
                        accessibilityLabel={`Actions for ${record.exercise}`}
                        accessibilityState={{ expanded: openRecordActions === record.id }}
                        size="icon"
                        variant="ghost"
                        onPress={() => setOpenRecordActions(openRecordActions === record.id ? undefined : record.id)}>
                        <SymbolView
                          name={{ android: 'more_horiz', ios: 'ellipsis', web: 'more_horiz' }}
                          size={18}
                          tintColor={colors.mutedForeground}
                        />
                      </Button>
                    </View>
                    {openRecordActions === record.id && (
                      <View className="flex-row justify-end">
                        <Button size="sm" variant="ghost" onPress={() => {
                          setOpenRecordActions(undefined);
                          startEditingPr(record);
                        }}>
                          <Text>Edit</Text>
                        </Button>
                        <Button size="sm" variant="ghost" onPress={() => {
                          setOpenRecordActions(undefined);
                          removePr(record);
                        }}>
                          <Text className="text-destructive">Delete</Text>
                        </Button>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>

        {(isLoggingPr || visibleRecords.length > 0) && (
          <View className="bg-background px-5 py-4">
            {isLoggingPr ? (
              <Button
                disabled={!canSavePr || isSavingPr}
                size="lg"
                onPress={savePr}>
                <Text>{isSavingPr ? 'Saving…' : editingPrId ? 'Update PR' : 'Save PR'}</Text>
              </Button>
            ) : (
              <Button disabled={!selectedType} size="lg" onPress={startNewPr}>
                <Text>Log a PR</Text>
              </Button>
            )}
          </View>
        )}
      </Animated.View>
    </SafeAreaView>
  );
}
