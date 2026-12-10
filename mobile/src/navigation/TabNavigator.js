import React, { useContext } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Feather } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';
import { colors } from '../theme/colors';

import OverviewScreen from '../screens/OverviewScreen';
import ThreatsScreen from '../screens/ThreatsScreen';
import LiveFeedScreen from '../screens/LiveFeedScreen';
import UserManagementScreen from '../screens/UserManagementScreen';
import EmployeePortalScreen from '../screens/EmployeePortalScreen';
import SettingsScreen from '../screens/SettingsScreen';

const Tab = createBottomTabNavigator();

export default function TabNavigator() {
  const { user } = useContext(AuthContext);
  const role = user?.role || 'employee';
  const isAdmin = role === 'admin';
  const isEmployee = role === 'employee';

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 60,
          display: 'flex',
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
        },
        tabBarIcon: ({ color, size }) => {
          let iconName = 'shield';
          if (route.name === 'Overview') iconName = 'home';
          else if (route.name === 'Threats') iconName = 'alert-triangle';
          else if (route.name === 'LiveFeed') iconName = 'activity';
          else if (route.name === 'Users') iconName = 'users';
          else if (route.name === 'MySecurity') iconName = 'shield';
          else if (route.name === 'Settings') iconName = 'settings';

          return <Feather name={iconName} size={size || 20} color={color} />;
        },
      })}
    >
      {!isEmployee ? (
        <>
          <Tab.Screen
            name="Overview"
            component={OverviewScreen}
            options={{ tabBarLabel: 'Overview' }}
          />
          <Tab.Screen
            name="Threats"
            component={ThreatsScreen}
            options={{ tabBarLabel: 'Threats' }}
          />
          <Tab.Screen
            name="LiveFeed"
            component={LiveFeedScreen}
            options={{ tabBarLabel: 'Live Feed' }}
          />
          <Tab.Screen
            name="Users"
            component={UserManagementScreen}
            options={{ tabBarLabel: isAdmin ? 'Users' : 'Team' }}
          />
        </>
      ) : (
        <Tab.Screen
          name="MySecurity"
          component={EmployeePortalScreen}
          options={{ tabBarLabel: 'My Security' }}
        />
      )}
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ tabBarLabel: isEmployee ? 'Account' : 'Settings' }}
      />
    </Tab.Navigator>
  );
}
