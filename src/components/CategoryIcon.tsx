import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  ArrowLeftRight,
  Briefcase,
  Car,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Percent,
  PlusCircle,
  RotateCcw,
  ShoppingBag,
  ShoppingBasket,
  Tag,
  TrendingUp,
  Users,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react-native';

interface CategoryIconProps {
  icon: string | null | undefined;
  color: string;
  size?: number;
  containerSize?: number;
}

export function CategoryIcon({
  icon,
  color,
  size = 18,
  containerSize = 40,
}: CategoryIconProps) {
  const renderIcon = () => {
    switch (icon) {
      case 'utensils':
        return <Utensils size={size} color={color} />;
      case 'shopping-basket':
        return <ShoppingBasket size={size} color={color} />;
      case 'car':
        return <Car size={size} color={color} />;
      case 'zap':
        return <Zap size={size} color={color} />;
      case 'home':
        return <Home size={size} color={color} />;
      case 'shopping-bag':
        return <ShoppingBag size={size} color={color} />;
      case 'heart-pulse':
        return <HeartPulse size={size} color={color} />;
      case 'graduation-cap':
        return <GraduationCap size={size} color={color} />;
      case 'film':
        return <Film size={size} color={color} />;
      case 'users':
        return <Users size={size} color={color} />;
      case 'landmark':
        return <Landmark size={size} color={color} />;
      case 'briefcase':
        return <Briefcase size={size} color={color} />;
      case 'trending-up':
        return <TrendingUp size={size} color={color} />;
      case 'gift':
        return <Gift size={size} color={color} />;
      case 'percent':
        return <Percent size={size} color={color} />;
      case 'rotate-ccw':
        return <RotateCcw size={size} color={color} />;
      case 'wallet':
        return <Wallet size={size} color={color} />;
      case 'plus-circle':
        return <PlusCircle size={size} color={color} />;
      case 'transfer':
        return <ArrowLeftRight size={size} color={color} />;
      default:
        return <Tag size={size} color={color} />;
    }
  };

  return (
    <View
      style={[
        styles.badge,
        {
          width: containerSize,
          height: containerSize,
          borderRadius: containerSize * 0.34,
          backgroundColor: `${color}1C`,
        },
      ]}
    >
      {renderIcon()}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
