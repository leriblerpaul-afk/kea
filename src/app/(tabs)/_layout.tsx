import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components/TabBar';
import { useColors } from '@/theme/ThemeProvider';

export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.background } }}>
      <Tabs.Screen name="calendrier" />
      <Tabs.Screen name="envies" />
      <Tabs.Screen name="souvenirs" />
      <Tabs.Screen name="reglages" />
    </Tabs>
  );
}
