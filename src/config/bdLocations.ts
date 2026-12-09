import type { BdLocationDatabase } from '../types';

/**
 * Static Bangladesh Administrative Location Hierarchy Reference
 * (Divisions -> Districts -> Upazilas -> Unions/Wards -> Villages/Mahallas).
 */
export const INITIAL_BD_LOCATIONS: BdLocationDatabase = {
  divisions: [
    { id: 'div-dhk', parentId: null, nameBn: 'ঢাকা', nameEn: 'Dhaka', isActive: true },
    { id: 'div-ctg', parentId: null, nameBn: 'চট্টগ্রাম', nameEn: 'Chattogram', isActive: true },
    { id: 'div-raj', parentId: null, nameBn: 'রাজশাহী', nameEn: 'Rajshahi', isActive: true },
    { id: 'div-khl', parentId: null, nameBn: 'খুলনা', nameEn: 'Khulna', isActive: true },
    { id: 'div-bar', parentId: null, nameBn: 'বরিশাল', nameEn: 'Barishal', isActive: true },
    { id: 'div-syl', parentId: null, nameBn: 'সিলেট', nameEn: 'Sylhet', isActive: true },
    { id: 'div-rng', parentId: null, nameBn: 'রংপুর', nameEn: 'Rangpur', isActive: true },
    { id: 'div-mym', parentId: null, nameBn: 'ময়মনসিংহ', nameEn: 'Mymensingh', isActive: true },
  ],
  districts: [
    { id: 'dist-dhk', parentId: 'div-dhk', nameBn: 'ঢাকা', nameEn: 'Dhaka', isActive: true },
    { id: 'dist-gaz', parentId: 'div-dhk', nameBn: 'গাজীপুর', nameEn: 'Gazipur', isActive: true },
    { id: 'dist-nar', parentId: 'div-dhk', nameBn: 'নরসিংদী', nameEn: 'Narsingdi', isActive: true },
    { id: 'dist-ctg', parentId: 'div-ctg', nameBn: 'চট্টগ্রাম', nameEn: 'Chattogram', isActive: true },
    { id: 'dist-cox', parentId: 'div-ctg', nameBn: 'কক্সবাজার', nameEn: 'Cox’s Bazar', isActive: true },
    { id: 'dist-raj', parentId: 'div-raj', nameBn: 'রাজশাহী', nameEn: 'Rajshahi', isActive: true },
    { id: 'dist-bog', parentId: 'div-raj', nameBn: 'বগুড়া', nameEn: 'Bogura', isActive: true },
    { id: 'dist-khl', parentId: 'div-khl', nameBn: 'খুলনা', nameEn: 'Khulna', isActive: true },
    { id: 'dist-bar', parentId: 'div-bar', nameBn: 'বরিশাল', nameEn: 'Barishal', isActive: true },
    { id: 'dist-syl', parentId: 'div-syl', nameBn: 'সিলেট', nameEn: 'Sylhet', isActive: true },
    { id: 'dist-rng', parentId: 'div-rng', nameBn: 'রংপুর', nameEn: 'Rangpur', isActive: true },
    { id: 'dist-mym', parentId: 'div-mym', nameBn: 'ময়মনসিংহ', nameEn: 'Mymensingh', isActive: true },
  ],
  upazilas: [
    { id: 'upz-mirpur', parentId: 'dist-dhk', nameBn: 'মিরপুর', nameEn: 'Mirpur', isActive: true },
    { id: 'upz-dhanmondi', parentId: 'dist-dhk', nameBn: 'ধানমন্ডি', nameEn: 'Dhanmondi', isActive: true },
    { id: 'upz-uttara', parentId: 'dist-dhk', nameBn: 'উত্তরা', nameEn: 'Uttara', isActive: true },
    { id: 'upz-savar', parentId: 'dist-dhk', nameBn: 'সাভার', nameEn: 'Savar', isActive: true },
    { id: 'upz-gaz-sadar', parentId: 'dist-gaz', nameBn: 'গাজীপুর সদর', nameEn: 'Gazipur Sadar', isActive: true },
    { id: 'upz-raipura', parentId: 'dist-nar', nameBn: 'রায়পুরা', nameEn: 'Raipura', isActive: true },
    { id: 'upz-kotwali', parentId: 'dist-ctg', nameBn: 'কোতোয়ালী', nameEn: 'Kotwali', isActive: true },
    { id: 'upz-panchlaish', parentId: 'dist-ctg', nameBn: 'পাঁচলাইশ', nameEn: 'Panchlaish', isActive: true },
    { id: 'upz-boalia', parentId: 'dist-raj', nameBn: 'বোয়ালিয়া', nameEn: 'Boalia', isActive: true },
    { id: 'upz-sonadanga', parentId: 'dist-khl', nameBn: 'সোনাডাঙ্গা', nameEn: 'Sonadanga', isActive: true },
    { id: 'upz-bar-sadar', parentId: 'dist-bar', nameBn: 'বরিশাল সদর', nameEn: 'Barishal Sadar', isActive: true },
    { id: 'upz-syl-sadar', parentId: 'dist-syl', nameBn: 'সিলেট সদর', nameEn: 'Sylhet Sadar', isActive: true },
    { id: 'upz-rng-sadar', parentId: 'dist-rng', nameBn: 'রংপুর সদর', nameEn: 'Rangpur Sadar', isActive: true },
    { id: 'upz-mym-sadar', parentId: 'dist-mym', nameBn: 'ময়মনসিংহ সদর', nameEn: 'Mymensingh Sadar', isActive: true },
  ],
  unions: [
    { id: 'uni-pallabi', parentId: 'upz-mirpur', nameBn: 'পল্লবী / ওয়ার্ড ০২', nameEn: 'Pallabi / Ward 02', isActive: true },
    { id: 'uni-kafrul', parentId: 'upz-mirpur', nameBn: 'কাফরুল / ওয়ার্ড ১৪', nameEn: 'Kafrul / Ward 14', isActive: true },
    { id: 'uni-dhanmondi-15', parentId: 'upz-dhanmondi', nameBn: 'ধানমন্ডি ওয়ার্ড ১৫', nameEn: 'Dhanmondi Ward 15', isActive: true },
    { id: 'uni-anderkilla', parentId: 'upz-kotwali', nameBn: 'আন্দরকিল্লা', nameEn: 'Anderkilla', isActive: true },
    { id: 'uni-sabujbagh', parentId: 'upz-boalia', nameBn: 'সবুজবাগ / ওয়ার্ড ১৯', nameEn: 'Sabujbagh / Ward 19', isActive: true },
    { id: 'uni-sonadanga-1', parentId: 'upz-sonadanga', nameBn: 'সোনাডাঙ্গা ওয়ার্ড ১৭', nameEn: 'Sonadanga Ward 17', isActive: true },
    { id: 'uni-khadimnagar', parentId: 'upz-syl-sadar', nameBn: 'খাদিম নগর', nameEn: 'Khadim Nagar', isActive: true },
  ],
  villages: [
    { id: 'vil-mirpur10', parentId: 'uni-pallabi', nameBn: 'মিরপুর সেকশন ১০', nameEn: 'Mirpur Section 10', isActive: true },
    { id: 'vil-mirpur11', parentId: 'uni-pallabi', nameBn: 'মিরপুর সেকশন ১১', nameEn: 'Mirpur Section 11', isActive: true },
    { id: 'vil-jamalkhan', parentId: 'uni-anderkilla', nameBn: 'জামালখান', nameEn: 'Jamalkhan', isActive: true },
    { id: 'vil-padma-ab', parentId: 'uni-sabujbagh', nameBn: 'পদ্মা আবাসিক এলাকা', nameEn: 'Padma Residential Area', isActive: true },
    { id: 'vil-shib-bari', parentId: 'uni-sonadanga-1', nameBn: 'শিববাড়ী', nameEn: 'Shib Bari', isActive: true },
    { id: 'vil-shahparan', parentId: 'uni-khadimnagar', nameBn: 'শাহপরান গেট', nameEn: 'Shahparan Gate', isActive: true },
  ],
  cities: [],
  wards: [],
};
