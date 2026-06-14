import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../providers/ThemeProvider';
import { useAuth } from '../providers/AuthProvider';
import OwnerDashboardScreen from '../screens/owner/OwnerDashboardScreen';
import { Colors, Typography } from '../theme/colors';
import { useTranslation } from 'react-i18next';

// Auth screens
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import ResetPasswordScreen from '../screens/auth/ResetPasswordScreen';

// Driver screens
import HomeScreen from '../screens/driver/HomeScreen';
import SearchScreen from '../screens/driver/SearchScreen';
import SearchResultsScreen from '../screens/driver/SearchResultsScreen';
import ParkingDetailsScreen from '../screens/driver/ParkingDetailsScreen';
import ReservationsScreen from '../screens/driver/ReservationsScreen';
import ReservationHistoryScreen from '../screens/driver/ReservationHistoryScreen';
import DigitalTicketScreen from '../screens/driver/DigitalTicketScreen';
import PaymentScreen from '../screens/driver/PaymentScreen';
import PaymentMethodsScreen from '../screens/driver/PaymentMethodsScreen';
import NotificationsScreen from '../screens/driver/NotificationsScreen';
import ProfileScreen from '../screens/driver/ProfileScreen';

// Owner screens
import OwnerListingsScreen from '../screens/owner/OwnerListingsScreen';
import OwnerReviewsScreen from '../screens/owner/OwnerReviewsScreen';
import AddEditParkingScreen from '../screens/owner/AddEditParkingScreen';
import OwnerReservationsScreen from '../screens/owner/OwnerReservationsScreen';

// Admin screens
import AdminDashboardScreen from '../screens/admin/AdminDashboardScreen';
import AdminUsersScreen from '../screens/admin/AdminUsersScreen';
import AdminParkingsScreen from '../screens/admin/AdminParkingsScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function DriverTabs() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { t } = useTranslation();
  const canAccessOwnerFlow = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const isAdmin = user?.role === 'ADMIN';

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 84,
          paddingBottom: 24,
          paddingTop: 10,
        },
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { ...Typography.caption, marginTop: 2 },
        tabBarIcon: ({ focused, color }) => {
          let name: any;
          if (route.name === 'Home') name = focused ? 'home' : 'home-outline';
          else if (route.name === 'Reservations') name = focused ? 'calendar' : 'calendar-outline';
          else if (route.name === 'Owner') name = focused ? 'business' : 'business-outline';
          else if (route.name === 'Admin') name = focused ? 'settings' : 'settings-outline';
          else if (route.name === 'Profile') name = focused ? 'person' : 'person-outline';
          return <Ionicons name={name} size={22} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: t('home') }} />
      <Tab.Screen name="Reservations" component={ReservationsScreen} options={{ tabBarLabel: t('myReservations') }} />
      {canAccessOwnerFlow && (
        <Tab.Screen
          name="Owner"
          component={OwnerDashboardScreen}
          options={{ tabBarLabel: t('ownerTab') }}
        />
      )}
      {isAdmin && (
        <Tab.Screen
          name="Admin"
          component={AdminDashboardScreen}
          options={{ tabBarLabel: t('adminTab') }}
        />
      )}
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: t('profile') }} />
    </Tab.Navigator>
  );
}

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
    </Stack.Navigator>
  );
}

function AppStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="DriverTabs" component={DriverTabs} />
      <Stack.Screen name="Search" component={SearchScreen} options={{ presentation: 'modal' }} />
      <Stack.Screen name="SearchResults" component={SearchResultsScreen} />
      <Stack.Screen name="ParkingDetails" component={ParkingDetailsScreen} />
      <Stack.Screen name="Payment" component={PaymentScreen} />
      <Stack.Screen name="PaymentMethods" component={PaymentMethodsScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="DigitalTicket" component={DigitalTicketScreen} />
      <Stack.Screen name="History" component={ReservationHistoryScreen} />
      {/* Owner */}
      <Stack.Screen name="OwnerDashboard" component={OwnerDashboardScreen} />
      <Stack.Screen name="OwnerListings" component={OwnerListingsScreen} />
      <Stack.Screen name="AddParking" component={AddEditParkingScreen} />
      <Stack.Screen name="OwnerReservations" component={OwnerReservationsScreen} />
      <Stack.Screen name="OwnerReviews" component={OwnerReviewsScreen} />
      {/* Admin */}
      <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} />
      <Stack.Screen name="AdminUsers" component={AdminUsersScreen} />
      <Stack.Screen name="AdminParkings" component={AdminParkingsScreen} />
    </Stack.Navigator>
  );
}

export default function AppNavigator() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  return user ? <AppStack /> : <AuthStack />;
}
