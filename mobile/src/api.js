import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import {Platform} from 'react-native';

const expoHost = Constants.expoConfig?.hostUri?.split(':')[0];
const fallbackHost = Platform.OS === 'android' ? '10.0.2.2' : '192.168.1.3';
export const API_URL = process.env.EXPO_PUBLIC_API_URL || `http://${expoHost || fallbackHost}:4000/api`;
export const api = axios.create({ baseURL: API_URL, timeout: 20000 });
let unauthorizedHandler;

export const setUnauthorizedHandler = handler => {
  unauthorizedHandler = handler;
};

api.interceptors.request.use(async config => {
  const token = await AsyncStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(undefined, async error => {
  if (error.response?.status === 401) {
    await unauthorizedHandler?.();
  }
  return Promise.reject(error);
});
