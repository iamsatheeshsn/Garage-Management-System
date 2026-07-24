-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Jul 24, 2026 at 08:16 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `gms`
--

-- --------------------------------------------------------

--
-- Table structure for table `appointments`
--

CREATE TABLE `appointments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `vehicle_id` bigint(20) UNSIGNED NOT NULL,
  `service_id` bigint(20) UNSIGNED DEFAULT NULL,
  `service_package_id` bigint(20) UNSIGNED DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'requested',
  `scheduled_start` datetime NOT NULL,
  `scheduled_end` datetime DEFAULT NULL,
  `checked_in_at` datetime DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `cancel_reason` varchar(255) DEFAULT NULL,
  `source` varchar(30) NOT NULL DEFAULT 'admin',
  `notes` text DEFAULT NULL,
  `work_order_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `appointments`
--

INSERT INTO `appointments` (`id`, `uuid`, `tenant_id`, `branch_id`, `customer_id`, `vehicle_id`, `service_id`, `service_package_id`, `status`, `scheduled_start`, `scheduled_end`, `checked_in_at`, `cancelled_at`, `cancel_reason`, `source`, `notes`, `work_order_id`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '7db7e75e-eee0-4078-a11d-5e31048d118e', 1, 1, 1, 1, 1, NULL, 'requested', '2026-07-21 11:00:00', '2026-07-21 12:00:00', NULL, NULL, NULL, 'admin', 'Service request #1', 1, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(2, 'a9187ce4-a557-4b45-9c3d-851f28035aef', 1, 1, 2, 2, 2, NULL, 'confirmed', '2026-07-22 12:00:00', '2026-07-22 13:00:00', NULL, NULL, NULL, 'customer_portal', 'Service request #2', 2, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(3, '2ff1826a-4c55-4289-9f72-0d8c5545cec3', 1, 1, 3, 3, 3, NULL, 'checked_in', '2026-07-23 13:00:00', '2026-07-23 14:00:00', NULL, NULL, NULL, 'admin', 'Service request #3', 3, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(4, 'f12f267c-6013-4962-9d98-e9c8d1f5d7fd', 1, 1, 4, 4, 4, NULL, 'completed', '2026-07-24 14:00:00', '2026-07-24 15:00:00', NULL, NULL, NULL, 'customer_portal', 'Service request #4', 4, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(5, '8a095f59-3cf9-4722-bb7b-a1c182341a5b', 1, 1, 5, 5, 5, NULL, 'cancelled', '2026-07-25 15:00:00', '2026-07-25 16:00:00', NULL, NULL, NULL, 'admin', 'Service request #5', 5, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(6, '9226478e-e8d6-49ff-97ea-dd6899b496ef', 1, 1, 6, 6, 6, NULL, 'no_show', '2026-07-26 10:00:00', '2026-07-26 11:00:00', NULL, NULL, NULL, 'customer_portal', 'Service request #6', 6, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(7, 'ba13f537-06b0-4aa7-99ba-aebf110d8294', 1, 1, 7, 7, 7, NULL, 'confirmed', '2026-07-27 11:00:00', '2026-07-27 12:00:00', NULL, NULL, NULL, 'admin', 'Service request #7', 7, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(8, 'b3f20cd0-bff3-462d-b724-3f498bdc989a', 1, 1, 8, 8, 8, NULL, 'requested', '2026-07-28 12:00:00', '2026-07-28 13:00:00', NULL, NULL, NULL, 'customer_portal', 'Service request #8', 8, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(9, 'e78178ee-ee4f-4e6c-9385-6d079609677f', 1, 1, 9, 9, 9, NULL, 'checked_in', '2026-07-29 13:00:00', '2026-07-29 14:00:00', NULL, NULL, NULL, 'admin', 'Service request #9', 9, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(10, '08530cea-14a1-4302-b96c-0f67330ae972', 1, 1, 10, 10, 10, NULL, 'completed', '2026-07-30 14:00:00', '2026-07-30 15:00:00', NULL, NULL, NULL, 'customer_portal', 'Service request #10', 10, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(11, '97efc107-cc32-4ab4-878e-541be3df8f46', 1, 1, 11, 11, 11, NULL, 'confirmed', '2026-07-31 15:00:00', '2026-07-31 16:00:00', NULL, NULL, NULL, 'admin', 'Service request #11', 11, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(12, 'd935a5e8-387f-431a-9df7-c6ce2b731b00', 1, 1, 12, 12, 12, NULL, 'requested', '2026-08-01 10:00:00', '2026-08-01 11:00:00', NULL, NULL, NULL, 'customer_portal', 'Service request #12', 12, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `audit_logs`
--

CREATE TABLE `audit_logs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `actor_type` varchar(30) NOT NULL,
  `actor_id` bigint(20) UNSIGNED DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `entity_type` varchar(50) DEFAULT NULL,
  `entity_id` bigint(20) UNSIGNED DEFAULT NULL,
  `before_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`before_json`)),
  `after_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`after_json`)),
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `audit_logs`
--

INSERT INTO `audit_logs` (`id`, `tenant_id`, `actor_type`, `actor_id`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `ip_address`, `user_agent`, `created_at`) VALUES
(1, 1, 'staff_user', 1, 'demo.seeded_event_1', 'system', NULL, NULL, '{\"index\":1}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 23:37:05'),
(2, 1, 'staff_user', 1, 'demo.seeded_event_2', 'system', NULL, NULL, '{\"index\":2}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 22:37:05'),
(3, 1, 'staff_user', 1, 'demo.seeded_event_3', 'system', NULL, NULL, '{\"index\":3}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 21:37:05'),
(4, 1, 'staff_user', 1, 'demo.seeded_event_4', 'system', NULL, NULL, '{\"index\":4}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 20:37:05'),
(5, 1, 'staff_user', 1, 'demo.seeded_event_5', 'system', NULL, NULL, '{\"index\":5}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 19:37:05'),
(6, 1, 'staff_user', 1, 'demo.seeded_event_6', 'system', NULL, NULL, '{\"index\":6}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 18:37:05'),
(7, 1, 'staff_user', 1, 'demo.seeded_event_7', 'system', NULL, NULL, '{\"index\":7}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 17:37:05'),
(8, 1, 'staff_user', 1, 'demo.seeded_event_8', 'system', NULL, NULL, '{\"index\":8}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 16:37:05'),
(9, 1, 'staff_user', 1, 'demo.seeded_event_9', 'system', NULL, NULL, '{\"index\":9}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 15:37:05'),
(10, 1, 'staff_user', 1, 'demo.seeded_event_10', 'system', NULL, NULL, '{\"index\":10}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 14:37:05'),
(11, 1, 'staff_user', 1, 'demo.seeded_event_11', 'system', NULL, NULL, '{\"index\":11}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 13:37:05'),
(12, 1, 'staff_user', 1, 'demo.seeded_event_12', 'system', NULL, NULL, '{\"index\":12}', '127.0.0.1', 'DemoRefreshSeeder', '2026-07-23 12:37:05');

-- --------------------------------------------------------

--
-- Table structure for table `bays`
--

CREATE TABLE `bays` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(30) NOT NULL,
  `name` varchar(100) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `bays`
--

INSERT INTO `bays` (`id`, `uuid`, `tenant_id`, `branch_id`, `code`, `name`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 'f0f81fd7-1c4c-4581-bb14-707850f5f2df', 1, 1, 'BAY-01', 'Service Bay 1', 1, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(2, 'd40ff6b6-0509-4136-95c6-fb8497334fee', 1, 1, 'BAY-02', 'Service Bay 2', 1, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(3, '9131d889-1c03-4d83-912c-caccbd9cae11', 1, 1, 'BAY-03', 'Service Bay 3', 1, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(4, '89915da4-120a-4b45-9c12-6a986f51c920', 1, 1, 'BAY-04', 'Service Bay 4', 1, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(5, 'd84befa6-a414-4119-868b-90d2e44a83f9', 1, 1, 'BAY-05', 'Service Bay 5', 1, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(6, '9db0ef40-accd-491e-a388-effecc9a5fc4', 1, 1, 'BAY-06', 'Service Bay 6', 1, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(7, 'fb8959cd-16c9-497e-acf8-c1a36e158e8f', 1, 1, 'BAY-07', 'Service Bay 7', 1, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(8, '41d4f57d-f3a6-4d24-b09a-90c113d4d83d', 1, 1, 'BAY-08', 'Service Bay 8', 1, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(9, 'e1dbbe57-be7f-4539-aced-80ba324215d1', 1, 1, 'BAY-09', 'Service Bay 9', 1, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(10, '0d8d2c0b-c84e-4a44-9809-976e7cdb2618', 1, 1, 'BAY-10', 'Service Bay 10', 1, '2026-07-24 00:36:51', '2026-07-24 00:36:51');

-- --------------------------------------------------------

--
-- Table structure for table `branches`
--

CREATE TABLE `branches` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(30) NOT NULL,
  `name` varchar(150) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'active',
  `phone` varchar(30) DEFAULT NULL,
  `email` varchar(191) DEFAULT NULL,
  `address_line1` varchar(255) DEFAULT NULL,
  `address_line2` varchar(255) DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `postal_code` varchar(20) DEFAULT NULL,
  `country_code` char(2) DEFAULT NULL,
  `timezone` varchar(64) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `branches`
--

INSERT INTO `branches` (`id`, `uuid`, `tenant_id`, `code`, `name`, `status`, `phone`, `email`, `address_line1`, `address_line2`, `city`, `state`, `postal_code`, `country_code`, `timezone`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '9d088411-c529-45ff-9622-502a13d801c2', 1, 'HQ', 'Head Office', 'active', '022-4000-1000', NULL, NULL, NULL, 'Mumbai', NULL, NULL, 'IN', NULL, '2026-07-24 00:36:50', '2026-07-24 00:36:50', NULL),
(2, 'c2653fc4-382c-4c3e-ba33-4b2e159d1242', 1, 'WEST', 'Andheri West', 'active', '022-4000-2000', NULL, NULL, NULL, 'Mumbai', NULL, NULL, 'IN', NULL, '2026-07-24 00:36:50', '2026-07-24 00:36:50', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `branch_holidays`
--

CREATE TABLE `branch_holidays` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `holiday_date` date NOT NULL,
  `name` varchar(100) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `branch_staff_user`
--

CREATE TABLE `branch_staff_user` (
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `staff_user_id` bigint(20) UNSIGNED NOT NULL,
  `is_primary` tinyint(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `branch_staff_user`
--

INSERT INTO `branch_staff_user` (`branch_id`, `staff_user_id`, `is_primary`) VALUES
(1, 1, 1),
(1, 2, 1),
(1, 3, 1),
(1, 4, 1),
(1, 5, 1),
(1, 6, 1),
(1, 7, 1),
(1, 8, 1),
(1, 9, 1),
(1, 10, 1),
(1, 11, 1),
(1, 12, 1),
(1, 13, 1),
(1, 14, 1),
(2, 1, 0),
(2, 2, 0),
(2, 3, 0),
(2, 4, 0),
(2, 5, 0),
(2, 6, 0),
(2, 7, 0),
(2, 8, 0),
(2, 9, 0),
(2, 10, 0),
(2, 11, 0),
(2, 12, 0),
(2, 13, 0),
(2, 14, 0);

-- --------------------------------------------------------

--
-- Table structure for table `branch_working_hours`
--

CREATE TABLE `branch_working_hours` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `weekday` tinyint(3) UNSIGNED NOT NULL,
  `opens_at` time DEFAULT NULL,
  `closes_at` time DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `branch_working_hours`
--

INSERT INTO `branch_working_hours` (`id`, `tenant_id`, `branch_id`, `weekday`, `opens_at`, `closes_at`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 0, NULL, NULL, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(2, 1, 1, 1, '09:00:00', '18:00:00', '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(3, 1, 1, 2, '09:00:00', '18:00:00', '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(4, 1, 1, 3, '09:00:00', '18:00:00', '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(5, 1, 1, 4, '09:00:00', '18:00:00', '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(6, 1, 1, 5, '09:00:00', '18:00:00', '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(7, 1, 1, 6, '09:00:00', '18:00:00', '2026-07-24 00:36:51', '2026-07-24 00:36:51');

-- --------------------------------------------------------

--
-- Table structure for table `cache`
--

CREATE TABLE `cache` (
  `key` varchar(255) NOT NULL,
  `value` mediumtext NOT NULL,
  `expiration` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `cache_locks`
--

CREATE TABLE `cache_locks` (
  `key` varchar(255) NOT NULL,
  `owner` varchar(255) NOT NULL,
  `expiration` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `customers`
--

CREATE TABLE `customers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `customer_type` varchar(20) NOT NULL DEFAULT 'individual',
  `display_name` varchar(200) NOT NULL,
  `email` varchar(191) DEFAULT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `alt_phone` varchar(30) DEFAULT NULL,
  `tax_id` varchar(100) DEFAULT NULL,
  `billing_address_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`billing_address_json`)),
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `customers`
--

INSERT INTO `customers` (`id`, `uuid`, `tenant_id`, `customer_type`, `display_name`, `email`, `phone`, `alt_phone`, `tax_id`, `billing_address_json`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '86536569-9e4b-49f7-b053-c48a591a14dc', 1, 'individual', 'Demo Customer', 'customer@demo.local', '9810000001', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(2, 'b31e5050-4765-4c0d-9db6-20a015c6d5c0', 1, 'individual', 'Customer 2', 'customer2@demo.local', '9810000002', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(3, '3a2fbb81-c566-44f4-9a7c-718b699d2fe7', 1, 'individual', 'Customer 3', 'customer3@demo.local', '9810000003', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(4, 'f27c373e-f8ac-4c38-97fb-991597e3d5ce', 1, 'company', 'Customer 4', 'customer4@demo.local', '9810000004', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(5, 'b224ac51-d5a4-4791-b2c9-63f520f3cb34', 1, 'individual', 'Customer 5', 'customer5@demo.local', '9810000005', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(6, '75940a8f-e765-4b9c-8ef4-418bac781ebb', 1, 'individual', 'Customer 6', 'customer6@demo.local', '9810000006', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(7, '5b99c8fa-0081-45bc-93b0-47134a4da559', 1, 'individual', 'Customer 7', 'customer7@demo.local', '9810000007', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(8, '17ef7abf-1f48-48b5-a9d2-eb930a2608cd', 1, 'company', 'Customer 8', 'customer8@demo.local', '9810000008', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(9, 'fde197f7-9261-4d73-9d90-fc3e551527b3', 1, 'individual', 'Customer 9', 'customer9@demo.local', '9810000009', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(10, '2ecdbe0d-e102-4fb7-8092-752b69865686', 1, 'individual', 'Customer 10', 'customer10@demo.local', '9810000010', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(11, '120d9ea6-10ff-4a81-b7d8-5fd8953fa671', 1, 'individual', 'Customer 11', 'customer11@demo.local', '9810000011', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(12, 'ec0b2bfc-c2ab-4753-9ed6-11a92dc73bbc', 1, 'company', 'Customer 12', 'customer12@demo.local', '9810000012', NULL, NULL, NULL, 'Seeded demo customer', '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `customer_groups`
--

CREATE TABLE `customer_groups` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `customer_groups`
--

INSERT INTO `customer_groups` (`id`, `uuid`, `tenant_id`, `code`, `name`, `description`, `is_active`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 'a0edd04c-b7f5-4549-b6fb-f60a7cc50d7c', 1, 'GRP-01', 'Retail', NULL, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(2, 'ff08644d-03e6-42e3-820e-5e93d3e0155e', 1, 'GRP-02', 'Fleet', NULL, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(3, '4072b6b8-1a77-44c1-b1c9-aa2be8221db8', 1, 'GRP-03', 'VIP', NULL, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(4, '4f8b8ca9-4cfc-4526-a825-59e7e9c1543b', 1, 'GRP-04', 'Walk-in', NULL, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(5, '351b4950-ca1e-4b8b-963a-b7ecb56522a5', 1, 'GRP-05', 'Corporate', NULL, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(6, '852a0ff8-bcab-41ce-abad-7c3d08313d5d', 1, 'GRP-06', 'Insurance', NULL, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(7, 'd2bf936c-210e-409f-bf06-d9b89240b284', 1, 'GRP-07', 'Warranty', NULL, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(8, '792bd77c-2e92-46e2-8ebf-d9535752ccf3', 1, 'GRP-08', 'Online', NULL, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(9, 'aa52961f-ca3c-4ea6-8a05-48a43b3ef133', 1, 'GRP-09', 'Referral', NULL, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(10, '153117e5-0dbb-4b7b-ae69-c0ada11e8b12', 1, 'GRP-10', 'Staff', NULL, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `customer_group_customer`
--

CREATE TABLE `customer_group_customer` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `customer_group_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `customer_group_customer`
--

INSERT INTO `customer_group_customer` (`id`, `tenant_id`, `customer_group_id`, `customer_id`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(2, 1, 2, 2, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(3, 1, 3, 3, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(4, 1, 4, 4, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(5, 1, 5, 5, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(6, 1, 6, 6, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(7, 1, 7, 7, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(8, 1, 8, 8, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(9, 1, 9, 9, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(10, 1, 10, 10, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(11, 1, 1, 11, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(12, 1, 2, 12, '2026-07-24 00:36:59', '2026-07-24 00:36:59');

-- --------------------------------------------------------

--
-- Table structure for table `customer_users`
--

CREATE TABLE `customer_users` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED DEFAULT NULL,
  `fleet_account_id` bigint(20) UNSIGNED DEFAULT NULL,
  `name` varchar(150) NOT NULL,
  `email` varchar(191) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `password` varchar(255) DEFAULT NULL,
  `role` varchar(30) NOT NULL DEFAULT 'customer',
  `status` varchar(30) NOT NULL DEFAULT 'active',
  `remember_token` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `customer_users`
--

INSERT INTO `customer_users` (`id`, `uuid`, `tenant_id`, `customer_id`, `fleet_account_id`, `name`, `email`, `phone`, `password`, `role`, `status`, `remember_token`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '745e7eba-cd08-46d2-821f-77bf40dbf9e1', 1, 1, NULL, 'Demo Customer', 'customer@demo.local', '9810000001', '$2y$12$qS5gml7zQwoVACm5WUNhre48MebLfIQ/Jf85A1OozEUjcEnv75qlC', 'customer', 'active', NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(2, '3e15effe-09cd-450b-a5e4-ee8be3143b49', 1, 2, NULL, 'Customer 2', 'customer2@demo.local', '9810000002', '$2y$12$SRRAgQgmjk5qz21W7wvVAe3thi1cbP88wGNoDwyR/8VcfwJp39qUe', 'customer', 'active', NULL, '2026-07-24 00:37:00', '2026-07-24 00:37:00', NULL),
(3, '14a450ae-e288-4e31-bb20-7dd7563c9703', 1, 3, NULL, 'Customer 3', 'customer3@demo.local', '9810000003', '$2y$12$V2mhxFMRwQb9d5YTxBY3N.kCVgM64YDLGBulKnuZd54GV3J3olqrS', 'customer', 'active', NULL, '2026-07-24 00:37:00', '2026-07-24 00:37:00', NULL),
(4, '9d2f7ce3-79b9-4bca-8705-c8d9f505a45d', 1, 4, NULL, 'Customer 4', 'customer4@demo.local', '9810000004', '$2y$12$UWYVSuuIIBd6Q1WVDqXij./SRQB8MQN0mK1Sg/ayHp0Wuut526ZJi', 'customer', 'active', NULL, '2026-07-24 00:37:01', '2026-07-24 00:37:01', NULL),
(5, 'e2a9007f-6318-4e37-a706-9b89d3612dd0', 1, 5, NULL, 'Customer 5', 'customer5@demo.local', '9810000005', '$2y$12$r7/7v4GvWsiq8lNScadqvOHbINbrphCUGf5OedUHTUZeZksgXAKXK', 'customer', 'active', NULL, '2026-07-24 00:37:01', '2026-07-24 00:37:01', NULL),
(6, 'd9911008-12fe-47ff-951b-9084648bd945', 1, 6, NULL, 'Customer 6', 'customer6@demo.local', '9810000006', '$2y$12$pMyrp7YX5vyd.FrOO2QSWedEMTfOFsfJD3nxZCSVcxnSwHD7yw1s2', 'customer', 'active', NULL, '2026-07-24 00:37:02', '2026-07-24 00:37:02', NULL),
(7, 'f793ee4e-9340-4568-b99d-16e30e12df73', 1, 7, NULL, 'Customer 7', 'customer7@demo.local', '9810000007', '$2y$12$oUCXwFQZog/9NMU1vWIKzeSk0VaqdCXsoAy1MVsEcfcSnG0tPWO3K', 'customer', 'active', NULL, '2026-07-24 00:37:02', '2026-07-24 00:37:02', NULL),
(8, 'e9158d9e-31fd-4f59-8682-78acf6510c75', 1, 8, NULL, 'Customer 8', 'customer8@demo.local', '9810000008', '$2y$12$nBvPMXWBdU4/NZ6zGtCPk.zLMxcOH0u.ZnsxrMr9GRnFBLCwqD/Ri', 'customer', 'active', NULL, '2026-07-24 00:37:02', '2026-07-24 00:37:02', NULL),
(9, '450dcc40-fe7b-4529-bd92-9429bac5c04d', 1, 9, NULL, 'Customer 9', 'customer9@demo.local', '9810000009', '$2y$12$8r/W.u6nSSaWvgKHMcckm.xi8tx6f3Eh7ldnBv5gxqWCoSPBZn3HC', 'customer', 'active', NULL, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(10, '9d2970fd-a980-4aaf-899b-f17d86d04eb2', 1, 10, NULL, 'Customer 10', 'customer10@demo.local', '9810000010', '$2y$12$nimFoC90rt0II3eIy5sAyeYwj2DS8SZkCCJ8zCXKxCDjXTiMMrP/C', 'customer', 'active', NULL, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `device_registrations`
--

CREATE TABLE `device_registrations` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `owner_type` varchar(32) NOT NULL,
  `owner_id` bigint(20) UNSIGNED NOT NULL,
  `platform` varchar(32) NOT NULL,
  `push_token` varchar(512) DEFAULT NULL,
  `device_name` varchar(120) DEFAULT NULL,
  `app_version` varchar(40) DEFAULT NULL,
  `client_name` varchar(80) DEFAULT NULL,
  `last_seen_at` timestamp NULL DEFAULT NULL,
  `revoked_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `estimates`
--

CREATE TABLE `estimates` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `vehicle_id` bigint(20) UNSIGNED DEFAULT NULL,
  `work_order_id` bigint(20) UNSIGNED DEFAULT NULL,
  `estimate_number` varchar(40) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `estimate_date` date DEFAULT NULL,
  `valid_until` date DEFAULT NULL,
  `subtotal` decimal(14,2) NOT NULL DEFAULT 0.00,
  `discount_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `tax_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `total` decimal(14,2) NOT NULL DEFAULT 0.00,
  `notes` text DEFAULT NULL,
  `customer_notes` text DEFAULT NULL,
  `sent_at` datetime DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `rejected_at` datetime DEFAULT NULL,
  `created_by_staff_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `estimate_lines`
--

CREATE TABLE `estimate_lines` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `estimate_id` bigint(20) UNSIGNED NOT NULL,
  `work_order_line_id` bigint(20) UNSIGNED DEFAULT NULL,
  `line_type` varchar(20) NOT NULL DEFAULT 'service',
  `description` varchar(255) NOT NULL,
  `qty` decimal(14,3) NOT NULL DEFAULT 1.000,
  `unit_price` decimal(14,2) NOT NULL DEFAULT 0.00,
  `tax_rate_id` bigint(20) UNSIGNED DEFAULT NULL,
  `tax_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `line_total` decimal(14,2) NOT NULL DEFAULT 0.00,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `expenses`
--

CREATE TABLE `expenses` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `expense_number` varchar(40) DEFAULT NULL,
  `expense_date` date NOT NULL,
  `category` varchar(40) NOT NULL,
  `title` varchar(200) NOT NULL,
  `vendor_name` varchar(200) DEFAULT NULL,
  `payment_method` varchar(30) NOT NULL DEFAULT 'cash',
  `status` varchar(30) NOT NULL DEFAULT 'recorded',
  `amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `tax_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `total` decimal(14,2) NOT NULL DEFAULT 0.00,
  `reference_no` varchar(100) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `recorded_by_staff_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `expenses`
--

INSERT INTO `expenses` (`id`, `uuid`, `tenant_id`, `branch_id`, `expense_number`, `expense_date`, `category`, `title`, `vendor_name`, `payment_method`, `status`, `amount`, `tax_amount`, `total`, `reference_no`, `notes`, `recorded_by_staff_user_id`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '11916dd7-1e73-42de-a5c9-33a332833d30', 1, 1, 'EXP-0001', '2026-07-23', 'utilities', 'Workshop expense 1', 'Vendor 1', 'bank_transfer', 'recorded', 1000.00, 180.00, 1180.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(2, '67924d26-c043-4b5d-b9bb-bc83adc5eadd', 1, 1, 'EXP-0002', '2026-07-22', 'rent', 'Workshop expense 2', 'Vendor 2', 'bank_transfer', 'recorded', 2000.00, 360.00, 2360.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(3, '11da2b2c-fab9-409b-9265-1a99bfc75209', 1, 1, 'EXP-0003', '2026-07-21', 'supplies', 'Workshop expense 3', 'Vendor 3', 'bank_transfer', 'recorded', 3000.00, 540.00, 3540.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(4, '2fc7790b-7706-4707-9151-09dd798460c1', 1, 1, 'EXP-0004', '2026-07-20', 'travel', 'Workshop expense 4', 'Vendor 4', 'bank_transfer', 'recorded', 4000.00, 720.00, 4720.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(5, '3dc72371-456d-4b40-a551-97b3a66e8e90', 1, 1, 'EXP-0005', '2026-07-19', 'maintenance', 'Workshop expense 5', 'Vendor 5', 'bank_transfer', 'recorded', 5000.00, 900.00, 5900.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(6, '036b70db-eefa-43b2-82b6-c046b125b7e6', 1, 1, 'EXP-0006', '2026-07-18', 'utilities', 'Workshop expense 6', 'Vendor 6', 'bank_transfer', 'recorded', 6000.00, 1080.00, 7080.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(7, '28ca9427-d803-4e87-b097-246c56cf1007', 1, 1, 'EXP-0007', '2026-07-17', 'rent', 'Workshop expense 7', 'Vendor 7', 'bank_transfer', 'recorded', 7000.00, 1260.00, 8260.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(8, '208ba37b-3348-42d3-b9b0-41f14205bf55', 1, 1, 'EXP-0008', '2026-07-16', 'supplies', 'Workshop expense 8', 'Vendor 8', 'bank_transfer', 'recorded', 8000.00, 1440.00, 9440.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(9, 'd42dac2e-fd54-4649-b3db-9659eb971743', 1, 1, 'EXP-0009', '2026-07-15', 'travel', 'Workshop expense 9', 'Vendor 9', 'bank_transfer', 'recorded', 9000.00, 1620.00, 10620.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(10, '233bb48b-1aa8-40a7-bd2d-9ea5bd3d129e', 1, 1, 'EXP-0010', '2026-07-14', 'maintenance', 'Workshop expense 10', 'Vendor 10', 'bank_transfer', 'recorded', 10000.00, 1800.00, 11800.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(11, 'a9717983-d087-4262-a28d-ef2798a70757', 1, 1, 'EXP-0011', '2026-07-13', 'utilities', 'Workshop expense 11', 'Vendor 11', 'bank_transfer', 'recorded', 11000.00, 1980.00, 12980.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(12, '540ba11b-ac17-461d-a321-d72cb3718289', 1, 1, 'EXP-0012', '2026-07-12', 'rent', 'Workshop expense 12', 'Vendor 12', 'bank_transfer', 'recorded', 12000.00, 2160.00, 14160.00, NULL, NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `failed_jobs`
--

CREATE TABLE `failed_jobs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` varchar(255) NOT NULL,
  `connection` text NOT NULL,
  `queue` text NOT NULL,
  `payload` longtext NOT NULL,
  `exception` longtext NOT NULL,
  `failed_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `feature_flags`
--

CREATE TABLE `feature_flags` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `feature_key` varchar(100) NOT NULL,
  `is_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `fleet_accounts`
--

CREATE TABLE `fleet_accounts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `account_code` varchar(40) NOT NULL,
  `primary_contact_name` varchar(150) DEFAULT NULL,
  `primary_contact_phone` varchar(30) DEFAULT NULL,
  `primary_contact_email` varchar(191) DEFAULT NULL,
  `billing_email` varchar(191) DEFAULT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'active',
  `billing_cycle` varchar(20) NOT NULL DEFAULT 'monthly',
  `payment_terms_days` smallint(5) UNSIGNED NOT NULL DEFAULT 30,
  `credit_limit` decimal(14,2) DEFAULT NULL,
  `account_opened_on` date DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `fleet_accounts`
--

INSERT INTO `fleet_accounts` (`id`, `uuid`, `tenant_id`, `customer_id`, `account_code`, `primary_contact_name`, `primary_contact_phone`, `primary_contact_email`, `billing_email`, `status`, `billing_cycle`, `payment_terms_days`, `credit_limit`, `account_opened_on`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '92668d7a-141d-429d-b980-86974ad4a7e8', 1, 1, 'FLT-001', 'Demo Customer', '9810000001', 'customer@demo.local', 'customer@demo.local', 'active', 'monthly', 30, 100000.00, '2026-06-24', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(2, '5c30a38a-6f1e-403a-8d91-6cd5a1305671', 1, 2, 'FLT-002', 'Customer 2', '9810000002', 'customer2@demo.local', 'customer2@demo.local', 'active', 'monthly', 30, 200000.00, '2026-05-24', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(3, '37fe296a-4ad8-4e77-b71f-21d4a45a43ea', 1, 3, 'FLT-003', 'Customer 3', '9810000003', 'customer3@demo.local', 'customer3@demo.local', 'active', 'monthly', 30, 300000.00, '2026-04-24', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(4, 'bc853d8e-0bbe-4fd7-b37d-93fba1351e11', 1, 4, 'FLT-004', 'Customer 4', '9810000004', 'customer4@demo.local', 'customer4@demo.local', 'active', 'monthly', 30, 400000.00, '2026-03-24', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(5, 'd189cc14-6bcb-4cfa-862d-61758ffbb607', 1, 5, 'FLT-005', 'Customer 5', '9810000005', 'customer5@demo.local', 'customer5@demo.local', 'active', 'monthly', 30, 500000.00, '2026-02-24', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(6, '4a47e312-283b-4b37-94c7-6890e5929943', 1, 6, 'FLT-006', 'Customer 6', '9810000006', 'customer6@demo.local', 'customer6@demo.local', 'active', 'monthly', 30, 600000.00, '2026-01-24', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(7, 'c2c3773c-ec70-4d33-9869-18e2eca04dc5', 1, 7, 'FLT-007', 'Customer 7', '9810000007', 'customer7@demo.local', 'customer7@demo.local', 'active', 'monthly', 30, 700000.00, '2025-12-24', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(8, '820f0742-f027-434f-ae95-f105ca3f7a41', 1, 8, 'FLT-008', 'Customer 8', '9810000008', 'customer8@demo.local', 'customer8@demo.local', 'active', 'monthly', 30, 800000.00, '2025-11-24', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(9, '22abb377-d6a1-4d74-8446-023c0729da91', 1, 9, 'FLT-009', 'Customer 9', '9810000009', 'customer9@demo.local', 'customer9@demo.local', 'active', 'monthly', 30, 900000.00, '2025-10-24', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(10, 'fcc2bcd1-3bc5-4a47-896b-90e6063000e1', 1, 10, 'FLT-010', 'Customer 10', '9810000010', 'customer10@demo.local', 'customer10@demo.local', 'active', 'monthly', 30, 1000000.00, '2025-09-24', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `fleet_contracts`
--

CREATE TABLE `fleet_contracts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `fleet_account_id` bigint(20) UNSIGNED NOT NULL,
  `contract_number` varchar(40) NOT NULL,
  `title` varchar(200) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'draft',
  `start_date` date NOT NULL,
  `end_date` date DEFAULT NULL,
  `signed_on` date DEFAULT NULL,
  `contract_value` decimal(14,2) NOT NULL DEFAULT 0.00,
  `billing_cycle` varchar(20) NOT NULL DEFAULT 'monthly',
  `payment_terms_days` smallint(5) UNSIGNED NOT NULL DEFAULT 30,
  `vehicle_limit` int(10) UNSIGNED DEFAULT NULL,
  `auto_renew` tinyint(1) NOT NULL DEFAULT 0,
  `coverage_summary` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `fleet_contracts`
--

INSERT INTO `fleet_contracts` (`id`, `uuid`, `tenant_id`, `fleet_account_id`, `contract_number`, `title`, `status`, `start_date`, `end_date`, `signed_on`, `contract_value`, `billing_cycle`, `payment_terms_days`, `vehicle_limit`, `auto_renew`, `coverage_summary`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '01cd1192-4b58-485b-89dd-b59061ef9757', 1, 1, 'FC-0001', 'AMC Contract 1', 'active', '2026-06-24', '2027-06-24', NULL, 55000.00, 'monthly', 30, 11, 1, 'Full fleet AMC', 'Fleet AMC', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(2, 'af5da4c2-879a-4044-a282-dd97964d87e7', 1, 2, 'FC-0002', 'AMC Contract 2', 'active', '2026-06-24', '2027-06-24', NULL, 60000.00, 'monthly', 30, 12, 1, 'Full fleet AMC', 'Fleet AMC', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(3, 'd5f9b15a-c64d-4028-b17e-c1f284411379', 1, 3, 'FC-0003', 'AMC Contract 3', 'active', '2026-06-24', '2027-06-24', NULL, 65000.00, 'monthly', 30, 13, 1, 'Full fleet AMC', 'Fleet AMC', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(4, '055f038c-c46c-4eff-86dc-2be177ab2f5a', 1, 4, 'FC-0004', 'AMC Contract 4', 'active', '2026-06-24', '2027-06-24', NULL, 70000.00, 'monthly', 30, 14, 1, 'Full fleet AMC', 'Fleet AMC', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(5, '0962f85f-4126-4bd0-b6b2-d67c636e91f5', 1, 5, 'FC-0005', 'AMC Contract 5', 'active', '2026-06-24', '2027-06-24', NULL, 75000.00, 'monthly', 30, 15, 1, 'Full fleet AMC', 'Fleet AMC', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(6, 'acd62ccb-231c-431c-b6b1-7710e68d87a7', 1, 6, 'FC-0006', 'AMC Contract 6', 'active', '2026-06-24', '2027-06-24', NULL, 80000.00, 'monthly', 30, 16, 1, 'Full fleet AMC', 'Fleet AMC', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(7, 'e4f84459-d462-4c32-98f4-c800cdad136b', 1, 7, 'FC-0007', 'AMC Contract 7', 'active', '2026-06-24', '2027-06-24', NULL, 85000.00, 'monthly', 30, 17, 1, 'Full fleet AMC', 'Fleet AMC', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(8, '55252b7c-413e-4e66-a444-1a7647867d55', 1, 8, 'FC-0008', 'AMC Contract 8', 'active', '2026-06-24', '2027-06-24', NULL, 90000.00, 'monthly', 30, 18, 1, 'Full fleet AMC', 'Fleet AMC', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(9, '1b034f4a-67d0-4804-b6e9-7cfd7cc9faff', 1, 9, 'FC-0009', 'AMC Contract 9', 'active', '2026-06-24', '2027-06-24', NULL, 95000.00, 'monthly', 30, 19, 1, 'Full fleet AMC', 'Fleet AMC', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(10, 'fad78161-6cfa-47fc-84bd-162d21b9d9fc', 1, 10, 'FC-0010', 'AMC Contract 10', 'active', '2026-06-24', '2027-06-24', NULL, 100000.00, 'monthly', 30, 20, 1, 'Full fleet AMC', 'Fleet AMC', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `inspection_templates`
--

CREATE TABLE `inspection_templates` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(120) NOT NULL,
  `code` varchar(40) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `items_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`items_json`)),
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `sort_order` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `invoices`
--

CREATE TABLE `invoices` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `work_order_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `invoice_number` varchar(40) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `invoice_date` date DEFAULT NULL,
  `due_date` date DEFAULT NULL,
  `subtotal` decimal(14,2) NOT NULL DEFAULT 0.00,
  `discount_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `tax_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `total` decimal(14,2) NOT NULL DEFAULT 0.00,
  `amount_paid` decimal(14,2) NOT NULL DEFAULT 0.00,
  `amount_due` decimal(14,2) NOT NULL DEFAULT 0.00,
  `posted_at` datetime DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `invoices`
--

INSERT INTO `invoices` (`id`, `uuid`, `tenant_id`, `branch_id`, `work_order_id`, `customer_id`, `invoice_number`, `status`, `invoice_date`, `due_date`, `subtotal`, `discount_amount`, `tax_amount`, `total`, `amount_paid`, `amount_due`, `posted_at`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '72300974-be2a-464a-ac75-961dacbd1d15', 1, 1, 1, 1, 'INV-0001', 'posted', '2026-07-13', '2026-07-25', 2049.00, 0.00, 368.82, 2417.82, 0.00, 2417.82, '2026-07-13 06:07:03', 'Demo invoice 1', '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(2, '82d8fe51-b90c-4cc9-8c11-13750b318c54', 1, 1, 2, 2, 'INV-0002', 'posted', '2026-07-14', '2026-07-26', 1399.00, 0.00, 251.82, 1650.82, 0.00, 1650.82, '2026-07-14 06:07:03', 'Demo invoice 2', '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(3, '01e4aba9-7a18-4950-81ab-03b236e56f36', 1, 1, 3, 3, 'INV-0003', 'posted', '2026-07-15', '2026-07-27', 4149.00, 0.00, 746.82, 4895.82, 2447.91, 2447.91, '2026-07-15 06:07:03', 'Demo invoice 3', '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(4, '28ab48c9-5d76-4ef2-87b5-ca9485fd15f4', 1, 1, 4, 4, 'INV-0004', 'posted', '2026-07-16', '2026-07-28', 3199.00, 0.00, 575.82, 3774.82, 0.00, 3774.82, '2026-07-16 06:07:03', 'Demo invoice 4', '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(5, '824e34d0-919a-4131-9831-477d81a034ef', 1, 1, 5, 5, 'INV-0005', 'posted', '2026-07-17', '2026-07-29', 1749.00, 0.00, 314.82, 2063.82, 0.00, 2063.82, '2026-07-17 06:07:03', 'Demo invoice 5', '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(6, '871f03d1-d3c4-4212-9cc9-e45420a1262e', 1, 1, 6, 6, 'INV-0006', 'posted', '2026-07-18', '2026-07-30', 2799.00, 0.00, 503.82, 3302.82, 1651.41, 1651.41, '2026-07-18 06:07:04', 'Demo invoice 6', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(7, 'b563e5b9-bb40-4ea2-a8a9-748d2ff39cc6', 1, 1, 7, 7, 'INV-0007', 'posted', '2026-07-19', '2026-07-31', 2149.00, 0.00, 386.82, 2535.82, 0.00, 2535.82, '2026-07-19 06:07:04', 'Demo invoice 7', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(8, 'e75585d1-9f08-49a2-8c29-01dd2ce8e36d', 1, 1, 8, 8, 'INV-0008', 'paid', '2026-07-20', '2026-08-01', 1599.00, 0.00, 287.82, 1886.82, 1886.82, 0.00, '2026-07-20 06:07:04', 'Demo invoice 8', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(9, 'beeb1dfa-a41b-4a71-972c-f26075ca14d2', 1, 1, 9, 9, 'INV-0009', 'posted', '2026-07-21', '2026-08-02', 4949.00, 0.00, 890.82, 5839.82, 2919.91, 2919.91, '2026-07-21 06:07:04', 'Demo invoice 9', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(10, '826b3427-e6f2-487e-943b-41d814203f5b', 1, 1, 10, 10, 'INV-0010', 'posted', '2026-07-22', '2026-08-03', 1899.00, 0.00, 341.82, 2240.82, 0.00, 2240.82, '2026-07-22 06:07:04', 'Demo invoice 10', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(11, '51707c64-bdd3-426a-b0fb-f8acd7b137f2', 1, 1, 11, 11, 'INV-0011', 'posted', '2026-07-23', '2026-08-04', 2649.00, 0.00, 476.82, 3125.82, 0.00, 3125.82, '2026-07-23 06:07:04', 'Demo invoice 11', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(12, '9a56681c-4208-449c-964f-cd9ce9978e85', 1, 1, 12, 12, 'INV-0012', 'paid', '2026-07-24', '2026-08-05', 10099.00, 0.00, 1817.82, 11916.82, 11916.82, 0.00, '2026-07-24 06:07:04', 'Demo invoice 12', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `invoice_lines`
--

CREATE TABLE `invoice_lines` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `invoice_id` bigint(20) UNSIGNED NOT NULL,
  `work_order_line_id` bigint(20) UNSIGNED DEFAULT NULL,
  `line_type` varchar(20) NOT NULL,
  `description` varchar(255) NOT NULL,
  `qty` decimal(14,3) NOT NULL DEFAULT 1.000,
  `unit_price` decimal(14,2) NOT NULL DEFAULT 0.00,
  `tax_rate_id` bigint(20) UNSIGNED DEFAULT NULL,
  `tax_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `line_total` decimal(14,2) NOT NULL DEFAULT 0.00,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `invoice_lines`
--

INSERT INTO `invoice_lines` (`id`, `tenant_id`, `invoice_id`, `work_order_line_id`, `line_type`, `description`, `qty`, `unit_price`, `tax_rate_id`, `tax_amount`, `line_total`, `sort_order`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, 'labor', 'Engine Oil Change', 1.000, 1499.00, NULL, 0.00, 1499.00, 1, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(2, 1, 1, 2, 'part', 'Consumables / parts', 1.000, 550.00, NULL, 0.00, 550.00, 2, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(3, 1, 2, 3, 'labor', 'General Inspection', 1.000, 799.00, NULL, 0.00, 799.00, 1, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(4, 1, 2, 4, 'part', 'Consumables / parts', 1.000, 600.00, NULL, 0.00, 600.00, 2, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(5, 1, 3, 5, 'labor', 'Brake Pad Replacement', 1.000, 3499.00, NULL, 0.00, 3499.00, 1, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(6, 1, 3, 6, 'part', 'Consumables / parts', 1.000, 650.00, NULL, 0.00, 650.00, 2, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(7, 1, 4, 7, 'labor', 'AC Gas Top-up', 1.000, 2499.00, NULL, 0.00, 2499.00, 1, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(8, 1, 4, 8, 'part', 'Consumables / parts', 1.000, 700.00, NULL, 0.00, 700.00, 2, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(9, 1, 5, 9, 'labor', 'Wheel Alignment', 1.000, 999.00, NULL, 0.00, 999.00, 1, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(10, 1, 5, 10, 'part', 'Consumables / parts', 1.000, 750.00, NULL, 0.00, 750.00, 2, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(11, 1, 6, 11, 'labor', 'Battery Replacement', 1.000, 1999.00, NULL, 0.00, 1999.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(12, 1, 6, 12, 'part', 'Consumables / parts', 1.000, 800.00, NULL, 0.00, 800.00, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(13, 1, 7, 13, 'labor', 'Spark Plug Replacement', 1.000, 1299.00, NULL, 0.00, 1299.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(14, 1, 7, 14, 'part', 'Consumables / parts', 1.000, 850.00, NULL, 0.00, 850.00, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(15, 1, 8, 15, 'labor', 'Air Filter Replacement', 1.000, 699.00, NULL, 0.00, 699.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(16, 1, 8, 16, 'part', 'Consumables / parts', 1.000, 900.00, NULL, 0.00, 900.00, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(17, 1, 9, 17, 'labor', 'Full Car Detailing', 1.000, 3999.00, NULL, 0.00, 3999.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(18, 1, 9, 18, 'part', 'Consumables / parts', 1.000, 950.00, NULL, 0.00, 950.00, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(19, 1, 10, 19, 'labor', 'OBD Diagnostics', 1.000, 899.00, NULL, 0.00, 899.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(20, 1, 10, 20, 'part', 'Consumables / parts', 1.000, 1000.00, NULL, 0.00, 1000.00, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(21, 1, 11, 21, 'labor', 'Coolant Flush', 1.000, 1599.00, NULL, 0.00, 1599.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(22, 1, 11, 22, 'part', 'Consumables / parts', 1.000, 1050.00, NULL, 0.00, 1050.00, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(23, 1, 12, 23, 'labor', 'Clutch Overhaul', 1.000, 8999.00, NULL, 0.00, 8999.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(24, 1, 12, 24, 'part', 'Consumables / parts', 1.000, 1100.00, NULL, 0.00, 1100.00, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04');

-- --------------------------------------------------------

--
-- Table structure for table `jobs`
--

CREATE TABLE `jobs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `queue` varchar(255) NOT NULL,
  `payload` longtext NOT NULL,
  `attempts` tinyint(3) UNSIGNED NOT NULL,
  `reserved_at` int(10) UNSIGNED DEFAULT NULL,
  `available_at` int(10) UNSIGNED NOT NULL,
  `created_at` int(10) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `job_batches`
--

CREATE TABLE `job_batches` (
  `id` varchar(255) NOT NULL,
  `name` varchar(255) NOT NULL,
  `total_jobs` int(11) NOT NULL,
  `pending_jobs` int(11) NOT NULL,
  `failed_jobs` int(11) NOT NULL,
  `failed_job_ids` longtext NOT NULL,
  `options` mediumtext DEFAULT NULL,
  `cancelled_at` int(11) DEFAULT NULL,
  `created_at` int(11) NOT NULL,
  `finished_at` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `loyalty_members`
--

CREATE TABLE `loyalty_members` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `loyalty_tier_id` bigint(20) UNSIGNED DEFAULT NULL,
  `member_code` varchar(40) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'active',
  `points_balance` int(11) NOT NULL DEFAULT 0,
  `lifetime_earned` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `lifetime_redeemed` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `enrolled_on` date NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `loyalty_members`
--

INSERT INTO `loyalty_members` (`id`, `uuid`, `tenant_id`, `customer_id`, `loyalty_tier_id`, `member_code`, `status`, `points_balance`, `lifetime_earned`, `lifetime_redeemed`, `enrolled_on`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '08e27aa5-a0ae-4c72-9a6c-0cd58acd1718', 1, 1, 1, 'LM-0001', 'active', 100, 150, 50, '2026-06-24', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(2, 'f081160e-d527-4fbe-9602-ffdbb6aaca54', 1, 2, 2, 'LM-0002', 'active', 200, 300, 100, '2026-05-24', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(3, '91d609e6-600e-45a5-aff5-2272f703af3a', 1, 3, 3, 'LM-0003', 'active', 300, 450, 150, '2026-04-24', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(4, '00bacb2f-40be-44af-8e05-d9f0c738504f', 1, 4, 4, 'LM-0004', 'active', 400, 600, 200, '2026-03-24', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(5, 'ed1b045b-5e76-4539-80e5-e1f5a76035fc', 1, 5, 5, 'LM-0005', 'active', 500, 750, 250, '2026-02-24', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(6, 'ddbaac62-66a1-4be5-8ff6-aa813ccf4ebe', 1, 6, 6, 'LM-0006', 'active', 600, 900, 300, '2026-01-24', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(7, '74f18561-c582-4173-97ee-cd234d512a79', 1, 7, 7, 'LM-0007', 'active', 700, 1050, 350, '2025-12-24', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(8, '1540fc7e-5bca-46e1-a60b-caa4f39dcc33', 1, 8, 8, 'LM-0008', 'active', 800, 1200, 400, '2025-11-24', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(9, '5916691b-9cf5-4572-9675-26a5d77aaf0e', 1, 9, 9, 'LM-0009', 'active', 900, 1350, 450, '2025-10-24', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(10, 'b6ed4553-51cd-423b-a683-a54ceeee0772', 1, 10, 10, 'LM-0010', 'active', 1000, 1500, 500, '2025-09-24', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `loyalty_point_entries`
--

CREATE TABLE `loyalty_point_entries` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `loyalty_member_id` bigint(20) UNSIGNED NOT NULL,
  `entry_type` varchar(20) NOT NULL,
  `points` int(11) NOT NULL,
  `balance_after` int(11) NOT NULL,
  `reason` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `loyalty_programs`
--

CREATE TABLE `loyalty_programs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(120) NOT NULL DEFAULT 'Garage Rewards',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `earn_spend_amount` decimal(12,2) NOT NULL DEFAULT 100.00,
  `earn_points` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `point_value` decimal(12,4) NOT NULL DEFAULT 1.0000,
  `min_redeem_points` int(10) UNSIGNED NOT NULL DEFAULT 100,
  `welcome_bonus_points` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `points_expiry_days` int(10) UNSIGNED DEFAULT NULL,
  `terms` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `loyalty_programs`
--

INSERT INTO `loyalty_programs` (`id`, `uuid`, `tenant_id`, `name`, `is_active`, `earn_spend_amount`, `earn_points`, `point_value`, `min_redeem_points`, `welcome_bonus_points`, `points_expiry_days`, `terms`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '6d518a5f-8776-416b-825f-ac3bb412c337', 1, 'Demo Loyalty', 1, 100.00, 1, 1.0000, 100, 50, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `loyalty_tiers`
--

CREATE TABLE `loyalty_tiers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(80) NOT NULL,
  `min_points` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `earn_multiplier` decimal(5,2) NOT NULL DEFAULT 1.00,
  `benefits` varchar(500) DEFAULT NULL,
  `sort_order` smallint(5) UNSIGNED NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `loyalty_tiers`
--

INSERT INTO `loyalty_tiers` (`id`, `uuid`, `tenant_id`, `code`, `name`, `min_points`, `earn_multiplier`, `benefits`, `sort_order`, `is_active`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '34a813f6-f8c4-4e82-99e3-fd4bcb147e9c', 1, 'BRO1', 'Bronze', 0, 1.00, 'Bronze member benefits', 1, 1, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(2, 'cf92c1b7-e0e6-4a5f-b1fd-c00404a4b690', 1, 'SIL2', 'Silver', 500, 1.10, 'Silver member benefits', 2, 1, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(3, '4f986faf-b57b-4270-815a-bbcb251ae7f0', 1, 'GOL3', 'Gold', 1000, 1.20, 'Gold member benefits', 3, 1, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(4, 'b39093bb-3162-4316-ae80-933b8308c6c8', 1, 'PLA4', 'Platinum', 1500, 1.30, 'Platinum member benefits', 4, 1, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(5, '87c7e674-4a68-4088-929f-992d738d056e', 1, 'ELI5', 'Elite', 2000, 1.40, 'Elite member benefits', 5, 1, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(6, '4ebd61ba-e12b-417f-ae55-0354c273c6c1', 1, 'VIP6', 'VIP', 2500, 1.50, 'VIP member benefits', 6, 1, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(7, '66edc7c6-270b-439d-ae5d-4ecc69955bd2', 1, 'PAR7', 'Partner', 3000, 1.60, 'Partner member benefits', 7, 1, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(8, 'aba18671-8358-402c-8303-e0443b5de68f', 1, 'STA8', 'Staff', 3500, 1.70, 'Staff member benefits', 8, 1, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(9, 'b121429f-97d5-493b-bb7b-89cde8ca2847', 1, 'FLE9', 'Fleet', 4000, 1.80, 'Fleet member benefits', 9, 1, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(10, '6f17ed1f-84a1-4903-af63-ff74f00db57f', 1, 'FAM10', 'Family', 4500, 1.90, 'Family member benefits', 10, 1, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `marketing_coupons`
--

CREATE TABLE `marketing_coupons` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `discount_type` varchar(20) NOT NULL DEFAULT 'percent',
  `discount_value` decimal(12,2) NOT NULL,
  `currency_code` char(3) NOT NULL DEFAULT 'INR',
  `max_redemptions` int(10) UNSIGNED DEFAULT NULL,
  `times_redeemed` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `min_amount` decimal(12,2) DEFAULT NULL,
  `applies_to` varchar(30) NOT NULL DEFAULT 'all',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `starts_at` timestamp NULL DEFAULT NULL,
  `ends_at` timestamp NULL DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `marketing_coupons`
--

INSERT INTO `marketing_coupons` (`id`, `uuid`, `tenant_id`, `code`, `name`, `description`, `discount_type`, `discount_value`, `currency_code`, `max_redemptions`, `times_redeemed`, `min_amount`, `applies_to`, `is_active`, `starts_at`, `ends_at`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '9fcf0064-98dd-4908-8c0b-c72670cedd71', 1, 'SAVE10', 'Save 10 coupon', 'Demo coupon', 'fixed', 100.00, 'INR', 100, 1, 500.00, 'all', 1, '2026-07-14 00:37:04', '2026-09-24 00:37:04', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(2, '49d6fc14-fd99-4d83-a17d-6ce1731709d3', 1, 'SAVE20', 'Save 20 coupon', 'Demo coupon', 'percent', 4.00, 'INR', 100, 2, 500.00, 'all', 1, '2026-07-14 00:37:04', '2026-09-24 00:37:04', NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(3, '6f976f58-fe45-4edb-bfa9-d8ec384c5aca', 1, 'SAVE30', 'Save 30 coupon', 'Demo coupon', 'fixed', 300.00, 'INR', 100, 3, 500.00, 'all', 1, '2026-07-14 00:37:05', '2026-09-24 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(4, 'f501dc14-a3cd-4b11-997e-db1f03289035', 1, 'SAVE40', 'Save 40 coupon', 'Demo coupon', 'percent', 8.00, 'INR', 100, 4, 500.00, 'all', 1, '2026-07-14 00:37:05', '2026-09-24 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(5, '91aa7cd2-42dc-4d4b-88c7-475ba0ea4f6d', 1, 'SAVE50', 'Save 50 coupon', 'Demo coupon', 'fixed', 500.00, 'INR', 100, 5, 500.00, 'all', 1, '2026-07-14 00:37:05', '2026-09-24 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(6, 'f3ae7807-4eb2-45c4-8b3e-99f03573090b', 1, 'SAVE60', 'Save 60 coupon', 'Demo coupon', 'percent', 12.00, 'INR', 100, 6, 500.00, 'all', 1, '2026-07-14 00:37:05', '2026-09-24 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(7, 'df495636-89f2-430c-8189-b865eb389eed', 1, 'SAVE70', 'Save 70 coupon', 'Demo coupon', 'fixed', 700.00, 'INR', 100, 7, 500.00, 'all', 1, '2026-07-14 00:37:05', '2026-09-24 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(8, '920a837a-46d9-4fb2-bcd6-9941f31ff0d6', 1, 'SAVE80', 'Save 80 coupon', 'Demo coupon', 'percent', 16.00, 'INR', 100, 8, 500.00, 'all', 1, '2026-07-14 00:37:05', '2026-09-24 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(9, '9dbeb2cd-6bbb-486e-bd2f-bc8a9de417b2', 1, 'SAVE90', 'Save 90 coupon', 'Demo coupon', 'fixed', 900.00, 'INR', 100, 9, 500.00, 'all', 1, '2026-07-14 00:37:05', '2026-09-24 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(10, '647f6abc-7f67-46b5-a6af-fcae51ed6092', 1, 'SAVE100', 'Save 100 coupon', 'Demo coupon', 'percent', 20.00, 'INR', 100, 10, 500.00, 'all', 1, '2026-07-14 00:37:05', '2026-09-24 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `marketing_promotions`
--

CREATE TABLE `marketing_promotions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) NOT NULL,
  `title` varchar(160) NOT NULL,
  `headline` varchar(200) DEFAULT NULL,
  `description` varchar(1000) DEFAULT NULL,
  `promo_type` varchar(30) NOT NULL DEFAULT 'seasonal',
  `discount_type` varchar(20) NOT NULL DEFAULT 'none',
  `discount_value` decimal(12,2) DEFAULT NULL,
  `channel` varchar(30) NOT NULL DEFAULT 'all',
  `priority` smallint(5) UNSIGNED NOT NULL DEFAULT 0,
  `badge_label` varchar(60) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `featured` tinyint(1) NOT NULL DEFAULT 0,
  `starts_at` timestamp NULL DEFAULT NULL,
  `ends_at` timestamp NULL DEFAULT NULL,
  `terms` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `impressions` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `conversions` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `marketing_promotions`
--

INSERT INTO `marketing_promotions` (`id`, `uuid`, `tenant_id`, `code`, `title`, `headline`, `description`, `promo_type`, `discount_type`, `discount_value`, `channel`, `priority`, `badge_label`, `is_active`, `featured`, `starts_at`, `ends_at`, `terms`, `notes`, `impressions`, `conversions`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '5325d164-7385-4d82-a7f9-c6c642bcd0d1', 1, 'PROMO-1', 'Season promo 1', 'Limited offer 1', 'Workshop promotion', 'seasonal', 'percent', 6.00, 'all', 1, NULL, 1, 1, '2026-07-19 00:37:04', '2026-08-23 00:37:04', NULL, NULL, 0, 0, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(2, '9e546e34-1787-450f-876a-858599e1b231', 1, 'PROMO-2', 'Season promo 2', 'Limited offer 2', 'Workshop promotion', 'seasonal', 'percent', 7.00, 'all', 2, NULL, 1, 1, '2026-07-19 00:37:04', '2026-08-23 00:37:04', NULL, NULL, 0, 0, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(3, 'f1cb7c09-68af-45af-937c-ecc4afb2c4e3', 1, 'PROMO-3', 'Season promo 3', 'Limited offer 3', 'Workshop promotion', 'seasonal', 'percent', 8.00, 'all', 3, NULL, 1, 1, '2026-07-19 00:37:05', '2026-08-23 00:37:05', NULL, NULL, 0, 0, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(4, '1aa645cf-6787-4627-bbe5-d5cd132e726c', 1, 'PROMO-4', 'Season promo 4', 'Limited offer 4', 'Workshop promotion', 'seasonal', 'percent', 9.00, 'all', 4, NULL, 1, 0, '2026-07-19 00:37:05', '2026-08-23 00:37:05', NULL, NULL, 0, 0, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(5, '1efd47ee-bba1-49e8-b55b-26a02b4df328', 1, 'PROMO-5', 'Season promo 5', 'Limited offer 5', 'Workshop promotion', 'seasonal', 'percent', 10.00, 'all', 5, NULL, 1, 0, '2026-07-19 00:37:05', '2026-08-23 00:37:05', NULL, NULL, 0, 0, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(6, 'dc0ac24c-e888-4171-a7e1-2beed02718bc', 1, 'PROMO-6', 'Season promo 6', 'Limited offer 6', 'Workshop promotion', 'seasonal', 'percent', 11.00, 'all', 6, NULL, 1, 0, '2026-07-19 00:37:05', '2026-08-23 00:37:05', NULL, NULL, 0, 0, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(7, '8a1593d4-de1d-4901-b147-090a5a61cae2', 1, 'PROMO-7', 'Season promo 7', 'Limited offer 7', 'Workshop promotion', 'seasonal', 'percent', 12.00, 'all', 7, NULL, 1, 0, '2026-07-19 00:37:05', '2026-08-23 00:37:05', NULL, NULL, 0, 0, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(8, '39f6f665-0fc2-4a2d-9ed4-2092d87fbce0', 1, 'PROMO-8', 'Season promo 8', 'Limited offer 8', 'Workshop promotion', 'seasonal', 'percent', 13.00, 'all', 8, NULL, 1, 0, '2026-07-19 00:37:05', '2026-08-23 00:37:05', NULL, NULL, 0, 0, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(9, 'a0c9c839-bce6-4fc1-b6e4-28e7ab1fafbe', 1, 'PROMO-9', 'Season promo 9', 'Limited offer 9', 'Workshop promotion', 'seasonal', 'percent', 14.00, 'all', 9, NULL, 1, 0, '2026-07-19 00:37:05', '2026-08-23 00:37:05', NULL, NULL, 0, 0, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(10, '5b21a250-41ad-4eae-88af-98926008da02', 1, 'PROMO-10', 'Season promo 10', 'Limited offer 10', 'Workshop promotion', 'seasonal', 'percent', 15.00, 'all', 10, NULL, 1, 0, '2026-07-19 00:37:05', '2026-08-23 00:37:05', NULL, NULL, 0, 0, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `migrations`
--

CREATE TABLE `migrations` (
  `id` int(10) UNSIGNED NOT NULL,
  `migration` varchar(255) NOT NULL,
  `batch` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `migrations`
--

INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES
(1, '0001_01_01_000000_create_users_table', 1),
(2, '0001_01_01_000001_create_cache_table', 1),
(3, '0001_01_01_000002_create_jobs_table', 1),
(4, '2026_07_22_095044_create_personal_access_tokens_table', 1),
(5, '2026_07_22_100000_create_tenancy_tables', 1),
(6, '2026_07_22_100100_create_identity_and_branch_tables', 1),
(7, '2026_07_22_110000_create_saas_auth_foundation_tables', 1),
(8, '2026_07_22_120000_create_mdm_and_appointment_tables', 1),
(9, '2026_07_22_130000_create_ops_inventory_billing_tables', 1),
(10, '2026_07_23_140000_add_workflow_inspection_fields', 2),
(11, '2026_07_23_150000_create_device_registrations_table', 3),
(12, '2026_07_23_160000_add_platform_roles_support', 4),
(13, '2026_07_23_170000_create_subscription_invoices_table', 5),
(14, '2026_07_23_180000_create_subscription_payments_table', 6),
(15, '2026_07_23_190000_create_subscription_coupons_table', 7),
(16, '2026_07_23_200000_create_subscription_tax_rates_table', 8),
(17, '2026_07_23_210000_create_platform_email_providers_table', 9),
(18, '2026_07_23_220000_create_platform_sms_providers_table', 10),
(19, '2026_07_23_230000_create_platform_whatsapp_providers_table', 11),
(20, '2026_07_23_240000_create_platform_payment_gateways_table', 12),
(21, '2026_07_23_250000_create_platform_settings_table', 13),
(22, '2026_07_23_260000_create_platform_backup_runs_table', 14),
(23, '2026_07_23_270000_create_branch_working_hours_tables', 15),
(24, '2026_07_23_280000_create_bays_table', 16),
(25, '2026_07_23_290000_create_customer_groups_tables', 17),
(26, '2026_07_23_300000_create_vehicle_documents_table', 18),
(27, '2026_07_23_160000_create_inspection_templates_table', 19),
(28, '2026_07_23_170000_create_service_categories_table', 20),
(29, '2026_07_23_310000_create_purchase_orders_tables', 21),
(30, '2026_07_23_320000_create_purchase_returns_tables', 22),
(31, '2026_07_23_330000_create_supplier_payments_table', 23),
(32, '2026_07_24_100000_create_staff_attendance_and_shifts_tables', 24),
(33, '2026_07_24_110000_create_estimates_tables', 25),
(34, '2026_07_24_120000_create_expenses_table', 26),
(35, '2026_07_24_130000_create_warranty_tables', 27),
(36, '2026_07_24_140000_create_fleet_accounts_table', 28),
(37, '2026_07_24_150000_create_fleet_contracts_table', 29),
(38, '2026_07_24_160000_add_fleet_fields_to_vehicles_table', 30),
(39, '2026_07_24_170000_create_marketing_coupons_table', 31),
(40, '2026_07_24_180000_create_marketing_promotions_table', 32),
(41, '2026_07_24_190000_create_loyalty_tables', 33);

-- --------------------------------------------------------

--
-- Table structure for table `number_series`
--

CREATE TABLE `number_series` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `series_type` varchar(40) NOT NULL,
  `prefix` varchar(20) NOT NULL,
  `next_number` bigint(20) UNSIGNED NOT NULL DEFAULT 1,
  `padding` tinyint(3) UNSIGNED NOT NULL DEFAULT 6,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `number_series`
--

INSERT INTO `number_series` (`id`, `tenant_id`, `branch_id`, `series_type`, `prefix`, `next_number`, `padding`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 'work_order', 'WO-', 1, 6, '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(2, 1, 1, 'estimate', 'EST-', 1, 6, '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(3, 1, 1, 'invoice', 'INV-', 1, 6, '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(4, 1, 1, 'expense', 'EXP-', 1, 6, '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(5, 1, 1, 'warranty_claim', 'WRC-', 1, 6, '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(6, 1, 1, 'fleet_account', 'FLT-', 1, 6, '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(7, 1, 1, 'fleet_contract', 'FLC-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(8, 1, 1, 'loyalty_member', 'LOY-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(9, 1, 1, 'payment_receipt', 'RCP-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(10, 1, 1, 'credit_note', 'CN-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(11, 1, 1, 'grn', 'GRN-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(12, 1, 1, 'purchase_order', 'PO-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(13, 1, 1, 'purchase_return', 'PR-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(14, 1, 1, 'supplier_payment', 'SPAY-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(15, 1, 1, 'stock_transfer', 'TRF-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(16, 1, 2, 'work_order', 'WO-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(17, 1, 2, 'estimate', 'EST-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(18, 1, 2, 'invoice', 'INV-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(19, 1, 2, 'expense', 'EXP-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(20, 1, 2, 'warranty_claim', 'WRC-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(21, 1, 2, 'fleet_account', 'FLT-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(22, 1, 2, 'fleet_contract', 'FLC-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(23, 1, 2, 'loyalty_member', 'LOY-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(24, 1, 2, 'payment_receipt', 'RCP-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(25, 1, 2, 'credit_note', 'CN-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(26, 1, 2, 'grn', 'GRN-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(27, 1, 2, 'purchase_order', 'PO-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(28, 1, 2, 'purchase_return', 'PR-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(29, 1, 2, 'supplier_payment', 'SPAY-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51'),
(30, 1, 2, 'stock_transfer', 'TRF-', 1, 6, '2026-07-24 00:36:51', '2026-07-24 00:36:51');

-- --------------------------------------------------------

--
-- Table structure for table `parts`
--

CREATE TABLE `parts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `sku` varchar(60) NOT NULL,
  `name` varchar(200) NOT NULL,
  `brand` varchar(100) DEFAULT NULL,
  `category` varchar(100) DEFAULT NULL,
  `uom` varchar(20) NOT NULL DEFAULT 'pcs',
  `tax_rate_id` bigint(20) UNSIGNED DEFAULT NULL,
  `default_sell_price` decimal(14,2) NOT NULL DEFAULT 0.00,
  `min_stock` decimal(14,3) DEFAULT NULL,
  `max_stock` decimal(14,3) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `parts`
--

INSERT INTO `parts` (`id`, `uuid`, `tenant_id`, `sku`, `name`, `brand`, `category`, `uom`, `tax_rate_id`, `default_sell_price`, `min_stock`, `max_stock`, `is_active`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '0175a3e1-d546-4689-8d84-93c4ce5a7186', 1, 'SKU-OIL-5W30', 'Engine Oil 5W-30 4L', 'Castrol', 'Lubricants', 'ea', 1, 2200.00, 2.000, 50.000, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(2, 'baa904fc-4949-4dec-9fd3-02b1f95c98d5', 1, 'SKU-PAD-FR', 'Front Brake Pads', 'Bosch', 'Brakes', 'ea', 1, 1800.00, 2.000, 50.000, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(3, '961ab9d4-25e4-4f69-8cfe-9ad4f4b0f147', 1, 'SKU-PAD-RR', 'Rear Brake Pads', 'Bosch', 'Brakes', 'ea', 1, 1400.00, 2.000, 50.000, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(4, '4bbb2922-2d45-4aa2-9a53-abad1535a261', 1, 'SKU-FIL-AIR', 'Air Filter', 'Mann', 'Filters', 'ea', 1, 450.00, 2.000, 50.000, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(5, '4b16ba27-d1c5-454a-8ca4-aefd171ec2fe', 1, 'SKU-FIL-OIL', 'Oil Filter', 'Mann', 'Filters', 'ea', 1, 350.00, 2.000, 50.000, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(6, 'b0c2c584-7df5-4f06-aa28-6dae2fcd4e8e', 1, 'SKU-BAT-45', 'Battery 45Ah', 'Exide', 'Electrical', 'ea', 1, 5200.00, 2.000, 50.000, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(7, '834998f0-096e-449b-a4b5-3653b365473d', 1, 'SKU-SPARK', 'Spark Plug Iridium', 'NGK', 'Engine', 'ea', 1, 650.00, 2.000, 50.000, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(8, '9f6e0eac-ef4b-4cd0-b0d0-cf8892ab0ca7', 1, 'SKU-WIPER', 'Wiper Blade Pair', 'Bosch', 'Accessories', 'ea', 1, 799.00, 2.000, 50.000, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(9, '81a53e6f-59c5-4539-8b2d-772618b15cc0', 1, 'SKU-COOL', 'Coolant 3L', 'Shell', 'Lubricants', 'ea', 1, 680.00, 2.000, 50.000, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(10, '98117b45-dafb-4046-8e09-d45d981d780f', 1, 'SKU-AC-GAS', 'AC Refrigerant R134a', 'Refron', 'AC', 'ea', 1, 1200.00, 2.000, 50.000, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(11, '7a4ffd2e-596b-4cfc-bea1-35663898e2c1', 1, 'SKU-TYRE', 'Tyre 185/65 R15', 'MRF', 'Tyres', 'ea', 1, 4500.00, 2.000, 50.000, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(12, '6b2ace8b-766b-4f3e-9b87-65a0cff62352', 1, 'SKU-DISC', 'Brake Disc Rotor', 'Brembo', 'Brakes', 'ea', 1, 3200.00, 2.000, 50.000, 1, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `password_reset_tokens`
--

CREATE TABLE `password_reset_tokens` (
  `email` varchar(255) NOT NULL,
  `token` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `payments`
--

CREATE TABLE `payments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `receipt_number` varchar(40) DEFAULT NULL,
  `method` varchar(30) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'recorded',
  `amount` decimal(14,2) NOT NULL,
  `paid_at` datetime NOT NULL,
  `reference_no` varchar(100) DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `idempotency_key` varchar(80) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `payments`
--

INSERT INTO `payments` (`id`, `uuid`, `tenant_id`, `branch_id`, `customer_id`, `receipt_number`, `method`, `status`, `amount`, `paid_at`, `reference_no`, `notes`, `idempotency_key`, `created_at`, `updated_at`) VALUES
(1, 'b6828e6d-2ef5-47b9-88bb-13b55bb86ae7', 1, 1, 3, 'RCP-0003', 'cash', 'recorded', 2447.91, '2026-07-17 06:07:03', 'PAY-3', NULL, NULL, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(2, 'dc46b491-4897-4b50-ac0b-c9fdc226a129', 1, 1, 6, 'RCP-0006', 'upi', 'recorded', 1651.41, '2026-07-20 06:07:04', 'PAY-6', NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(3, '427475c4-3948-4201-8030-8674c5d52381', 1, 1, 8, 'RCP-0008', 'upi', 'recorded', 1886.82, '2026-07-22 06:07:04', 'PAY-8', NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(4, '16ca6363-da58-4831-a7ea-cf19ac19f320', 1, 1, 9, 'RCP-0009', 'cash', 'recorded', 2919.91, '2026-07-23 06:07:04', 'PAY-9', NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(5, '1b2a0574-6cda-400f-8162-7bbf088f366a', 1, 1, 12, 'RCP-0012', 'upi', 'recorded', 11916.82, '2026-07-26 06:07:04', 'PAY-12', NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04');

-- --------------------------------------------------------

--
-- Table structure for table `payment_allocations`
--

CREATE TABLE `payment_allocations` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `payment_id` bigint(20) UNSIGNED NOT NULL,
  `invoice_id` bigint(20) UNSIGNED NOT NULL,
  `amount` decimal(14,2) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `payment_allocations`
--

INSERT INTO `payment_allocations` (`id`, `tenant_id`, `payment_id`, `invoice_id`, `amount`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 3, 2447.91, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(2, 1, 2, 6, 1651.41, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(3, 1, 3, 8, 1886.82, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(4, 1, 4, 9, 2919.91, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(5, 1, 5, 12, 11916.82, '2026-07-24 00:37:04', '2026-07-24 00:37:04');

-- --------------------------------------------------------

--
-- Table structure for table `permissions`
--

CREATE TABLE `permissions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(100) NOT NULL,
  `name` varchar(150) NOT NULL,
  `module` varchar(50) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `permissions`
--

INSERT INTO `permissions` (`id`, `code`, `name`, `module`, `created_at`, `updated_at`) VALUES
(1, 'tenants.settings', 'Manage tenant settings', 'tenancy', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(2, 'branches.manage', 'Manage branches', 'organization', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(3, 'branches.view_all', 'Access all branches', 'organization', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(4, 'users.manage', 'Manage staff users', 'identity', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(5, 'roles.manage', 'Manage roles', 'identity', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(6, 'customers.write', 'Create/update customers', 'crm', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(7, 'customers.read', 'View customers', 'crm', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(8, 'vehicles.write', 'Create/update vehicles', 'vehicle', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(9, 'vehicles.read', 'View vehicles', 'vehicle', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(10, 'appointments.manage', 'Manage appointments', 'scheduling', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(11, 'work_orders.manage', 'Manage work orders', 'work_order', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(12, 'work_orders.qc', 'QC sign-off', 'work_order', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(13, 'estimates.send', 'Send estimates', 'work_order', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(14, 'inventory.adjust', 'Stock adjustments', 'inventory', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(15, 'inventory.issue', 'Issue/return parts', 'inventory', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(16, 'inventory.manage', 'Manage parts master', 'inventory', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(17, 'invoices.post', 'Post invoices', 'billing', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(18, 'payments.collect', 'Collect payments', 'billing', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(19, 'reports.view', 'View reports', 'reporting', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(20, 'audit.view', 'View audit logs', 'audit', '2026-07-22 23:34:13', '2026-07-22 23:34:13'),
(21, 'platform.tenants.manage', 'Manage tenants', 'platform', '2026-07-23 00:28:47', '2026-07-23 00:28:47'),
(22, 'platform.tenants.read', 'View tenants', 'platform', '2026-07-23 00:28:47', '2026-07-23 00:28:47'),
(23, 'platform.plans.manage', 'Manage plans', 'platform', '2026-07-23 00:28:47', '2026-07-23 00:28:47'),
(24, 'platform.plans.read', 'View plans', 'platform', '2026-07-23 00:28:47', '2026-07-23 00:28:47'),
(25, 'platform.users.manage', 'Manage platform users', 'platform', '2026-07-23 00:28:47', '2026-07-23 00:28:47'),
(26, 'platform.billing.manage', 'Manage SaaS billing', 'platform', '2026-07-23 00:28:47', '2026-07-23 00:28:47'),
(27, 'platform.support', 'Support tools', 'platform', '2026-07-23 00:28:47', '2026-07-23 00:28:47'),
(28, 'platform.dashboard.view', 'View platform dashboard', 'platform', '2026-07-23 03:05:21', '2026-07-23 03:05:21'),
(29, 'platform.analytics.view', 'View SaaS analytics', 'platform', '2026-07-23 03:05:21', '2026-07-23 03:05:21'),
(30, 'platform.revenue.view', 'View revenue dashboard', 'platform', '2026-07-23 03:05:21', '2026-07-23 03:05:21'),
(31, 'platform.health.view', 'View system health', 'platform', '2026-07-23 03:05:21', '2026-07-23 03:05:21'),
(32, 'platform.branches.manage', 'Manage branches (platform)', 'platform', '2026-07-23 03:05:21', '2026-07-23 03:05:21'),
(33, 'platform.subscriptions.manage', 'Manage subscriptions', 'platform', '2026-07-23 03:05:21', '2026-07-23 03:05:21'),
(34, 'platform.roles.manage', 'Manage platform roles & permissions', 'platform', '2026-07-23 03:05:21', '2026-07-23 03:05:21'),
(35, 'platform.reports.view', 'View platform reports', 'platform', '2026-07-23 03:05:21', '2026-07-23 03:05:21');

-- --------------------------------------------------------

--
-- Table structure for table `personal_access_tokens`
--

CREATE TABLE `personal_access_tokens` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tokenable_type` varchar(255) NOT NULL,
  `tokenable_id` bigint(20) UNSIGNED NOT NULL,
  `name` text NOT NULL,
  `token` varchar(64) NOT NULL,
  `abilities` text DEFAULT NULL,
  `last_used_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `plans`
--

CREATE TABLE `plans` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `code` varchar(50) NOT NULL,
  `name` varchar(100) NOT NULL,
  `max_branches` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `max_users` int(10) UNSIGNED NOT NULL DEFAULT 5,
  `max_storage_mb` int(10) UNSIGNED NOT NULL DEFAULT 1024,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `meta_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`meta_json`)),
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `plans`
--

INSERT INTO `plans` (`id`, `uuid`, `code`, `name`, `max_branches`, `max_users`, `max_storage_mb`, `is_active`, `meta_json`, `created_at`, `updated_at`) VALUES
(1, '3af72ab2-f6f5-40e5-b0a8-8e91fdd5e949', 'starter', 'Starter', 1, 10, 2048, 1, '{\"monthly_price\":1999,\"currency\":\"INR\"}', '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(2, '34136f6d-5ff4-4f39-9b97-b0b55121eadd', 'growth', 'Growth', 5, 50, 10240, 1, '{\"monthly_price\":4999,\"currency\":\"INR\"}', '2026-07-24 00:36:50', '2026-07-24 00:36:50');

-- --------------------------------------------------------

--
-- Table structure for table `plan_entitlements`
--

CREATE TABLE `plan_entitlements` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `plan_id` bigint(20) UNSIGNED NOT NULL,
  `feature_key` varchar(100) NOT NULL,
  `is_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `limit_value` int(10) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `plan_entitlements`
--

INSERT INTO `plan_entitlements` (`id`, `plan_id`, `feature_key`, `is_enabled`, `limit_value`, `created_at`, `updated_at`) VALUES
(1, 1, 'inventory.transfers', 0, NULL, '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(2, 1, 'billing.cashier_sessions', 0, NULL, '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(3, 2, 'inventory.transfers', 1, NULL, '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(4, 2, 'billing.cashier_sessions', 1, NULL, '2026-07-24 00:36:50', '2026-07-24 00:36:50');

-- --------------------------------------------------------

--
-- Table structure for table `platform_backup_runs`
--

CREATE TABLE `platform_backup_runs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `status` varchar(32) NOT NULL DEFAULT 'pending',
  `trigger` varchar(32) NOT NULL DEFAULT 'manual',
  `size_bytes` bigint(20) UNSIGNED DEFAULT NULL,
  `path` varchar(500) DEFAULT NULL,
  `message` varchar(500) DEFAULT NULL,
  `included_database` tinyint(1) NOT NULL DEFAULT 1,
  `included_uploads` tinyint(1) NOT NULL DEFAULT 1,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `started_at` timestamp NULL DEFAULT NULL,
  `finished_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `platform_email_providers`
--

CREATE TABLE `platform_email_providers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `driver` varchar(30) NOT NULL DEFAULT 'smtp',
  `host` varchar(191) DEFAULT NULL,
  `port` smallint(5) UNSIGNED DEFAULT NULL,
  `encryption` varchar(20) DEFAULT NULL,
  `username` varchar(191) DEFAULT NULL,
  `password` text DEFAULT NULL,
  `api_key` text DEFAULT NULL,
  `api_domain` varchar(191) DEFAULT NULL,
  `from_email` varchar(191) NOT NULL,
  `from_name` varchar(120) DEFAULT NULL,
  `reply_to` varchar(191) DEFAULT NULL,
  `is_default` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `last_test_status` varchar(30) DEFAULT NULL,
  `last_test_message` text DEFAULT NULL,
  `last_tested_at` timestamp NULL DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `platform_email_providers`
--

INSERT INTO `platform_email_providers` (`id`, `uuid`, `code`, `name`, `description`, `driver`, `host`, `port`, `encryption`, `username`, `password`, `api_key`, `api_domain`, `from_email`, `from_name`, `reply_to`, `is_default`, `is_active`, `last_test_status`, `last_test_message`, `last_tested_at`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '6f1ff353-a792-4c7f-9738-33c4babd7c3e', 'LOG-DEFAULT', 'Log mailer', 'Writes mail to the application log', 'log', NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'noreply@demo.local', 'Demo Garage', NULL, 1, 1, 'untested', NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `platform_payment_gateways`
--

CREATE TABLE `platform_payment_gateways` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `driver` varchar(30) NOT NULL DEFAULT 'razorpay',
  `mode` varchar(20) NOT NULL DEFAULT 'test',
  `merchant_id` varchar(191) DEFAULT NULL,
  `public_key` varchar(255) DEFAULT NULL,
  `api_key` text DEFAULT NULL,
  `api_secret` text DEFAULT NULL,
  `webhook_secret` text DEFAULT NULL,
  `currency_code` varchar(3) NOT NULL DEFAULT 'INR',
  `statement_descriptor` varchar(22) DEFAULT NULL,
  `api_base_url` varchar(255) DEFAULT NULL,
  `is_default` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `last_test_status` varchar(30) DEFAULT NULL,
  `last_test_message` text DEFAULT NULL,
  `last_tested_at` timestamp NULL DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `platform_payment_gateways`
--

INSERT INTO `platform_payment_gateways` (`id`, `uuid`, `code`, `name`, `description`, `driver`, `mode`, `merchant_id`, `public_key`, `api_key`, `api_secret`, `webhook_secret`, `currency_code`, `statement_descriptor`, `api_base_url`, `is_default`, `is_active`, `last_test_status`, `last_test_message`, `last_tested_at`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '23c31177-7f87-4eb1-96eb-8b6072a2a481', 'MANUAL', 'Manual', 'Offline / manual payments', 'manual', 'live', NULL, NULL, NULL, NULL, NULL, 'INR', NULL, NULL, 1, 1, 'untested', NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `platform_settings`
--

CREATE TABLE `platform_settings` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `key` varchar(100) NOT NULL,
  `value_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`value_json`)),
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `platform_sms_providers`
--

CREATE TABLE `platform_sms_providers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `driver` varchar(30) NOT NULL DEFAULT 'twilio',
  `account_sid` varchar(191) DEFAULT NULL,
  `api_key` text DEFAULT NULL,
  `api_secret` text DEFAULT NULL,
  `sender_id` varchar(40) NOT NULL,
  `api_base_url` varchar(255) DEFAULT NULL,
  `country_code` varchar(8) DEFAULT NULL,
  `is_default` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `last_test_status` varchar(30) DEFAULT NULL,
  `last_test_message` text DEFAULT NULL,
  `last_tested_at` timestamp NULL DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `platform_sms_providers`
--

INSERT INTO `platform_sms_providers` (`id`, `uuid`, `code`, `name`, `description`, `driver`, `account_sid`, `api_key`, `api_secret`, `sender_id`, `api_base_url`, `country_code`, `is_default`, `is_active`, `last_test_status`, `last_test_message`, `last_tested_at`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '05f659d1-d5be-4dd2-9ffb-53404b228e6d', 'LOG-SMS', 'Log SMS', 'Writes SMS to the application log', 'log', NULL, NULL, NULL, 'GMSLOG', NULL, 'IN', 1, 1, 'untested', NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `platform_users`
--

CREATE TABLE `platform_users` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `name` varchar(150) NOT NULL,
  `email` varchar(191) NOT NULL,
  `password` varchar(255) NOT NULL,
  `role` varchar(50) NOT NULL DEFAULT 'support',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `last_login_at` timestamp NULL DEFAULT NULL,
  `remember_token` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `platform_users`
--

INSERT INTO `platform_users` (`id`, `uuid`, `name`, `email`, `password`, `role`, `is_active`, `last_login_at`, `remember_token`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '4260740e-45a1-490c-81e9-0859de4ec121', 'Platform Super Admin', 'platform@gms.local', '$2y$12$atBGAjC0ik.E1mlYfgMTtOgiAxOSnrDPLVzgEEljGoidoGZZsQB2S', 'platform_owner', 1, NULL, NULL, '2026-07-24 00:36:51', '2026-07-24 00:36:51', NULL),
(2, 'bd5a6ef2-f81d-4faa-bae8-529d65f5a601', 'Platform Operator', 'platform.user@gms.local', '$2y$12$2VAwheWkH9aBS0VMbkanseZtjRnngNrL9bJKj/kAXGfSJfUc/aMJ.', 'platform_user', 1, NULL, NULL, '2026-07-24 00:36:52', '2026-07-24 00:36:52', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `platform_whatsapp_providers`
--

CREATE TABLE `platform_whatsapp_providers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `driver` varchar(30) NOT NULL DEFAULT 'meta',
  `phone_number_id` varchar(80) DEFAULT NULL,
  `business_account_id` varchar(80) DEFAULT NULL,
  `api_token` text DEFAULT NULL,
  `api_secret` text DEFAULT NULL,
  `display_phone` varchar(40) NOT NULL,
  `api_base_url` varchar(255) DEFAULT NULL,
  `webhook_verify_token` varchar(191) DEFAULT NULL,
  `is_default` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `last_test_status` varchar(30) DEFAULT NULL,
  `last_test_message` text DEFAULT NULL,
  `last_tested_at` timestamp NULL DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `platform_whatsapp_providers`
--

INSERT INTO `platform_whatsapp_providers` (`id`, `uuid`, `code`, `name`, `description`, `driver`, `phone_number_id`, `business_account_id`, `api_token`, `api_secret`, `display_phone`, `api_base_url`, `webhook_verify_token`, `is_default`, `is_active`, `last_test_status`, `last_test_message`, `last_tested_at`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '30016acd-aa22-4bfb-b949-44f0745b3266', 'LOG-WA', 'Log WhatsApp', 'Writes WhatsApp to the application log', 'log', NULL, NULL, NULL, NULL, '+10000000000', NULL, NULL, 1, 1, 'untested', NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `purchase_orders`
--

CREATE TABLE `purchase_orders` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `supplier_id` bigint(20) UNSIGNED DEFAULT NULL,
  `po_number` varchar(40) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'draft',
  `order_date` date DEFAULT NULL,
  `expected_date` date DEFAULT NULL,
  `subtotal` decimal(14,2) NOT NULL DEFAULT 0.00,
  `tax_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `total` decimal(14,2) NOT NULL DEFAULT 0.00,
  `notes` text DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `submitted_at` datetime DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `ordered_at` datetime DEFAULT NULL,
  `received_at` datetime DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `purchase_orders`
--

INSERT INTO `purchase_orders` (`id`, `uuid`, `tenant_id`, `branch_id`, `supplier_id`, `po_number`, `status`, `order_date`, `expected_date`, `subtotal`, `tax_amount`, `total`, `notes`, `created_by`, `submitted_at`, `approved_at`, `ordered_at`, `received_at`, `cancelled_at`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '01cde98b-b8c3-43a6-b55b-4518cd2d02d1', 1, 1, 1, 'PO-0001', 'draft', '2026-07-23', '2026-07-25', 5250.00, 945.00, 6195.00, 'Demo PO 1', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(2, '2075fc36-6e63-4b36-8d72-b91eb6ef0341', 1, 1, 2, 'PO-0002', 'approved', '2026-07-22', '2026-07-26', 5500.00, 990.00, 6490.00, 'Demo PO 2', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(3, 'ad549335-d8d9-487d-a827-b9e0758c36b9', 1, 1, 3, 'PO-0003', 'ordered', '2026-07-21', '2026-07-27', 5750.00, 1035.00, 6785.00, 'Demo PO 3', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(4, '0f01fe48-56c4-4657-a3c1-3e8da2840800', 1, 1, 4, 'PO-0004', 'received', '2026-07-20', '2026-07-28', 6000.00, 1080.00, 7080.00, 'Demo PO 4', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(5, 'dd01722c-2693-4fcb-9354-55b79de98eab', 1, 1, 5, 'PO-0005', 'cancelled', '2026-07-19', '2026-07-29', 6250.00, 1125.00, 7375.00, 'Demo PO 5', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(6, '0c9ce2c3-cd7a-470d-8703-29e83ad69c13', 1, 1, 6, 'PO-0006', 'draft', '2026-07-18', '2026-07-30', 6500.00, 1170.00, 7670.00, 'Demo PO 6', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(7, 'd5792488-50eb-40c7-a4c9-8e5ad7e1c310', 1, 1, 7, 'PO-0007', 'approved', '2026-07-17', '2026-07-31', 6750.00, 1215.00, 7965.00, 'Demo PO 7', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(8, 'cd066a38-468b-48b0-b3cb-54d5674effa3', 1, 1, 8, 'PO-0008', 'ordered', '2026-07-16', '2026-08-01', 7000.00, 1260.00, 8260.00, 'Demo PO 8', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(9, '167777cc-fd0b-4a06-82c6-adaea628590e', 1, 1, 9, 'PO-0009', 'received', '2026-07-15', '2026-08-02', 7250.00, 1305.00, 8555.00, 'Demo PO 9', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(10, '4f415aff-ff84-44cf-9c3c-2afe063dbbed', 1, 1, 10, 'PO-0010', 'cancelled', '2026-07-14', '2026-08-03', 7500.00, 1350.00, 8850.00, 'Demo PO 10', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(11, '41887b4b-76a3-4c39-a540-05c1b7dbaf1a', 1, 1, 11, 'PO-0011', 'draft', '2026-07-13', '2026-08-04', 7750.00, 1395.00, 9145.00, 'Demo PO 11', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(12, 'e863fb0f-da8e-4739-9244-52b4327b60ba', 1, 1, 12, 'PO-0012', 'approved', '2026-07-12', '2026-08-05', 8000.00, 1440.00, 9440.00, 'Demo PO 12', 1, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `purchase_order_lines`
--

CREATE TABLE `purchase_order_lines` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `purchase_order_id` bigint(20) UNSIGNED NOT NULL,
  `part_id` bigint(20) UNSIGNED NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `qty_ordered` decimal(14,3) NOT NULL,
  `qty_received` decimal(14,3) NOT NULL DEFAULT 0.000,
  `unit_cost` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `line_total` decimal(14,2) NOT NULL DEFAULT 0.00,
  `sort_order` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `purchase_order_lines`
--

INSERT INTO `purchase_order_lines` (`id`, `uuid`, `tenant_id`, `purchase_order_id`, `part_id`, `description`, `qty_ordered`, `qty_received`, `unit_cost`, `line_total`, `sort_order`, `created_at`, `updated_at`) VALUES
(1, '2cf04380-7d6e-41dd-a59c-583596d16d27', 1, 1, 1, 'Engine Oil 5W-30 4L', 6.000, 0.000, 875.0000, 6195.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(2, '39c4df70-1364-4e0a-96c0-a28a7de7bf3a', 1, 2, 2, 'Front Brake Pads', 7.000, 0.000, 785.7100, 6490.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(3, '9151782e-45fa-4572-90f8-cae5f90e0710', 1, 3, 3, 'Rear Brake Pads', 8.000, 0.000, 718.7500, 6785.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(4, '6e532664-d75b-4622-99f1-5443d6969782', 1, 4, 4, 'Air Filter', 9.000, 0.000, 666.6700, 7080.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(5, '8da60477-4dfb-41bf-b2bc-2bb20cb0ac1e', 1, 5, 5, 'Oil Filter', 10.000, 0.000, 625.0000, 7375.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(6, 'c70a5e25-384c-4dc3-a8ef-30cc5340676a', 1, 6, 6, 'Battery 45Ah', 11.000, 0.000, 590.9100, 7670.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(7, '10887790-7cd6-4ebe-aa67-9c9d26fea19f', 1, 7, 7, 'Spark Plug Iridium', 12.000, 0.000, 562.5000, 7965.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(8, 'debb2a65-4e3b-4977-8521-275e79bf9906', 1, 8, 8, 'Wiper Blade Pair', 13.000, 0.000, 538.4600, 8260.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(9, '3eb9f592-7802-46af-990c-76769ac5b219', 1, 9, 9, 'Coolant 3L', 14.000, 0.000, 517.8600, 8555.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(10, '5c0318e3-fcf4-4727-b38b-45310fcd07e6', 1, 10, 10, 'AC Refrigerant R134a', 15.000, 0.000, 500.0000, 8850.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(11, 'def5f642-35c7-42da-8a2d-c7f1fe84f8e9', 1, 11, 11, 'Tyre 185/65 R15', 16.000, 0.000, 484.3800, 9145.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(12, 'a9de4aa1-e846-46a4-af42-47419c2a32b7', 1, 12, 12, 'Brake Disc Rotor', 17.000, 0.000, 470.5900, 9440.00, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04');

-- --------------------------------------------------------

--
-- Table structure for table `purchase_returns`
--

CREATE TABLE `purchase_returns` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `supplier_id` bigint(20) UNSIGNED DEFAULT NULL,
  `purchase_order_id` bigint(20) UNSIGNED DEFAULT NULL,
  `return_number` varchar(40) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'draft',
  `reason_code` varchar(50) DEFAULT NULL,
  `return_date` date DEFAULT NULL,
  `subtotal` decimal(14,2) NOT NULL DEFAULT 0.00,
  `tax_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `total` decimal(14,2) NOT NULL DEFAULT 0.00,
  `notes` text DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `submitted_at` datetime DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `purchase_return_lines`
--

CREATE TABLE `purchase_return_lines` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `purchase_return_id` bigint(20) UNSIGNED NOT NULL,
  `part_id` bigint(20) UNSIGNED NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `qty` decimal(14,3) NOT NULL,
  `unit_cost` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `line_total` decimal(14,2) NOT NULL DEFAULT 0.00,
  `sort_order` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `roles`
--

CREATE TABLE `roles` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `realm` varchar(20) NOT NULL DEFAULT 'tenant',
  `tenant_key` varchar(64) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED DEFAULT NULL,
  `code` varchar(50) NOT NULL,
  `name` varchar(100) NOT NULL,
  `is_system` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `roles`
--

INSERT INTO `roles` (`id`, `uuid`, `realm`, `tenant_key`, `tenant_id`, `code`, `name`, `is_system`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '0bb4300b-fc3b-4c7f-b4a2-9b646e463d53', 'tenant', 't:1', 1, 'tenant_owner', 'Tenant Owner', 1, '2026-07-22 23:34:14', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(2, '1e62c466-f30a-4c71-8ee5-c8444520e16e', 'tenant', 't:1', 1, 'branch_manager', 'Branch Manager', 1, '2026-07-22 23:34:14', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(3, 'ec43143e-2e77-4234-b168-0b6928e35047', 'tenant', 't:1', 1, 'service_advisor', 'Service Advisor', 1, '2026-07-22 23:34:14', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(4, 'f1cf238d-d205-4257-a081-e23f29d5851c', 'tenant', 't:1', 1, 'technician', 'Technician', 1, '2026-07-22 23:34:14', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(5, '4132fa38-02a2-4b4b-96fc-cb468b343334', 'tenant', 't:1', 1, 'supervisor', 'Supervisor / QC', 1, '2026-07-22 23:34:14', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(6, 'e7d42acc-3db6-4755-8197-e935fabdda4e', 'tenant', 't:1', 1, 'store_manager', 'Store Manager', 1, '2026-07-22 23:34:14', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(7, '1db8f12f-97be-46ce-9e86-2dbe042db90e', 'tenant', 't:1', 1, 'cashier', 'Cashier', 1, '2026-07-22 23:34:14', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(8, '0aed669e-e484-4546-a533-cb3b7999877b', 'tenant', 't:1', 1, 'accountant', 'Accountant', 1, '2026-07-22 23:34:14', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(9, 'd9ed2e01-79a2-47d6-a9f2-72b9f4d8f656', 'tenant', 't:1', 1, 'receptionist', 'Receptionist', 1, '2026-07-22 23:34:14', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(10, 'af6bdc47-7232-4ded-ab26-5ea1049049fa', 'tenant', 't:1', 1, 'auditor', 'Read-Only Auditor', 1, '2026-07-22 23:34:14', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(11, 'ea75da5c-a714-4fcb-b0b4-ef94d1a2f756', 'platform', 'platform', NULL, 'platform_owner', 'Platform Owner', 1, '2026-07-23 00:28:47', '2026-07-23 00:28:47', NULL),
(12, '57c90a11-a748-4d0e-93f9-ee6b73d9df75', 'platform', 'platform', NULL, 'platform_user', 'Platform User', 1, '2026-07-23 00:28:47', '2026-07-23 00:28:47', NULL),
(13, '3e0bfb8a-dbb2-49c8-957e-6bfd0ad4ee3e', 'tenant', 't:1', 1, 'quality_inspector', 'Quality Inspector', 1, '2026-07-23 00:41:38', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(14, '99bef904-586d-47c7-b057-8f872f53bdac', 'tenant', 't:1', 1, 'purchase_manager', 'Purchase Manager', 1, '2026-07-23 00:41:38', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(15, '904edf24-9469-4050-a814-e2286ff9622c', 'tenant', 't:1', 1, 'fleet_manager', 'Fleet Manager', 1, '2026-07-23 00:41:38', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(16, '237ac17e-4311-48ce-a81b-262d943ba430', 'tenant', 't:1', 1, 'support_executive', 'Customer Support Executive', 1, '2026-07-23 00:41:38', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(17, 'c25b5347-eed9-468c-bd2d-5e59fdab62d2', 'tenant', 't:2', 2, 'tenant_owner', 'Tenant Owner', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(18, '44e03626-1be6-43d4-ba4b-db8293f3e121', 'tenant', 't:2', 2, 'branch_manager', 'Branch Manager', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(19, '6ab8b14c-bbbc-4675-b568-d6aee0b2c5a4', 'tenant', 't:2', 2, 'service_advisor', 'Service Advisor', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(20, '6275dab2-ef19-40fb-a052-b6363d294953', 'tenant', 't:2', 2, 'technician', 'Technician', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(21, '6b9c0f80-65d7-495b-83ed-c8f72ec48b87', 'tenant', 't:2', 2, 'supervisor', 'Supervisor / QC', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(22, 'f1cb1d56-1dea-4bdc-957b-1625ec853db2', 'tenant', 't:2', 2, 'store_manager', 'Store Manager', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(23, 'a3e78663-5725-44c0-a27e-d22ced40c162', 'tenant', 't:2', 2, 'cashier', 'Cashier', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(24, '26a24606-4ffd-4466-bcc5-d6726f7752f5', 'tenant', 't:2', 2, 'accountant', 'Accountant', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(25, '1784d972-3a8d-46a8-9bb4-caefc14e5960', 'tenant', 't:2', 2, 'receptionist', 'Receptionist', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(26, 'f1d0d2fa-61b3-4e1d-90f6-319433d437d6', 'tenant', 't:2', 2, 'auditor', 'Read-Only Auditor', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(27, '9fdcbbc7-2fb9-460b-ab33-a9cd5f91b8f7', 'tenant', 't:2', 2, 'quality_inspector', 'Quality Inspector', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(28, '0cd794a1-751a-4abe-ada6-1ce582146121', 'tenant', 't:2', 2, 'purchase_manager', 'Purchase Manager', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(29, 'd7f7febc-4ddb-48fe-9f9d-9c243a4510cd', 'tenant', 't:2', 2, 'fleet_manager', 'Fleet Manager', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48'),
(30, '45de9a6b-6877-4ff6-8040-13f9a9314031', 'tenant', 't:2', 2, 'support_executive', 'Customer Support Executive', 1, '2026-07-23 02:48:34', '2026-07-24 00:36:48', '2026-07-24 00:36:48');

-- --------------------------------------------------------

--
-- Table structure for table `role_permission`
--

CREATE TABLE `role_permission` (
  `role_id` bigint(20) UNSIGNED NOT NULL,
  `permission_id` bigint(20) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `role_permission`
--

INSERT INTO `role_permission` (`role_id`, `permission_id`) VALUES
(1, 1),
(1, 2),
(1, 3),
(1, 4),
(1, 5),
(1, 6),
(1, 7),
(1, 8),
(1, 9),
(1, 10),
(1, 11),
(1, 12),
(1, 13),
(1, 14),
(1, 15),
(1, 16),
(1, 17),
(1, 18),
(1, 19),
(1, 20),
(2, 2),
(2, 4),
(2, 6),
(2, 7),
(2, 8),
(2, 9),
(2, 10),
(2, 11),
(2, 12),
(2, 13),
(2, 14),
(2, 15),
(2, 16),
(2, 17),
(2, 18),
(2, 19),
(3, 6),
(3, 7),
(3, 8),
(3, 9),
(3, 10),
(3, 11),
(3, 13),
(3, 19),
(4, 7),
(4, 9),
(4, 11),
(4, 15),
(5, 7),
(5, 9),
(5, 10),
(5, 11),
(5, 12),
(5, 19),
(6, 14),
(6, 15),
(6, 16),
(6, 19),
(7, 7),
(7, 17),
(7, 18),
(8, 7),
(8, 17),
(8, 18),
(8, 19),
(8, 20),
(9, 6),
(9, 7),
(9, 8),
(9, 9),
(9, 10),
(10, 7),
(10, 9),
(10, 19),
(10, 20),
(11, 21),
(11, 22),
(11, 23),
(11, 24),
(11, 25),
(11, 26),
(11, 27),
(11, 28),
(11, 29),
(11, 30),
(11, 31),
(11, 32),
(11, 33),
(11, 34),
(11, 35),
(12, 22),
(12, 24),
(12, 26),
(12, 27),
(12, 28),
(13, 7),
(13, 9),
(13, 11),
(13, 12),
(13, 19),
(14, 14),
(14, 15),
(14, 16),
(14, 19),
(15, 6),
(15, 7),
(15, 8),
(15, 9),
(15, 10),
(15, 11),
(15, 19),
(16, 6),
(16, 7),
(16, 9),
(16, 11),
(16, 19);

-- --------------------------------------------------------

--
-- Table structure for table `services`
--

CREATE TABLE `services` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(200) NOT NULL,
  `description` text DEFAULT NULL,
  `duration_minutes` int(10) UNSIGNED DEFAULT NULL,
  `default_price` decimal(14,2) NOT NULL DEFAULT 0.00,
  `tax_rate_id` bigint(20) UNSIGNED DEFAULT NULL,
  `service_category_id` bigint(20) UNSIGNED DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `services`
--

INSERT INTO `services` (`id`, `uuid`, `tenant_id`, `code`, `name`, `description`, `duration_minutes`, `default_price`, `tax_rate_id`, `service_category_id`, `is_active`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '75eae49d-5431-49e6-9bbe-f2943462e7ba', 1, 'OIL', 'Engine Oil Change', 'Engine Oil Change labour package', 60, 1499.00, 1, 1, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(2, '1c864fa6-d9fb-4035-b41a-0b9d0279cf18', 1, 'INSP', 'General Inspection', 'General Inspection labour package', 45, 799.00, 1, 2, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(3, '055839a2-407e-4d2f-abaa-dbdbc2c79bdc', 1, 'BRAKE', 'Brake Pad Replacement', 'Brake Pad Replacement labour package', 120, 3499.00, 1, 3, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(4, '096e1cc2-595a-4497-aaa3-80f30c56e80a', 1, 'AC', 'AC Gas Top-up', 'AC Gas Top-up labour package', 90, 2499.00, 1, 4, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(5, '985374ee-3579-4ac6-9a22-92f9ae63df28', 1, 'WHEEL', 'Wheel Alignment', 'Wheel Alignment labour package', 60, 999.00, 1, 5, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(6, '307aeae9-7542-4289-ab11-75fa844bf616', 1, 'BAT', 'Battery Replacement', 'Battery Replacement labour package', 45, 1999.00, 1, 6, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(7, '93d29eaf-e62c-46f3-8417-b0cf83724d20', 1, 'SPARK', 'Spark Plug Replacement', 'Spark Plug Replacement labour package', 60, 1299.00, 1, 7, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(8, 'dcaa9862-87d5-4ca1-af6b-2a14b442e54e', 1, 'FILTER', 'Air Filter Replacement', 'Air Filter Replacement labour package', 30, 699.00, 1, 8, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(9, '7a8fcbc0-14aa-4706-a590-a6c861cc0dd9', 1, 'DETAIL', 'Full Car Detailing', 'Full Car Detailing labour package', 180, 3999.00, 1, 9, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(10, '35f94179-e347-4107-b12e-b42ff9371b99', 1, 'DIAG', 'OBD Diagnostics', 'OBD Diagnostics labour package', 40, 899.00, 1, 10, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(11, '3aa56d82-5528-4ecc-b795-f6d951ea05e9', 1, 'COOL', 'Coolant Flush', 'Coolant Flush labour package', 75, 1599.00, 1, 1, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(12, '5b975bbc-c35f-417e-9820-1260477045be', 1, 'CLUTCH', 'Clutch Overhaul', 'Clutch Overhaul labour package', 300, 8999.00, 1, 2, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `service_categories`
--

CREATE TABLE `service_categories` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` text DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `sort_order` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `service_categories`
--

INSERT INTO `service_categories` (`id`, `uuid`, `tenant_id`, `code`, `name`, `description`, `is_active`, `sort_order`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '3510a40e-1aa4-467b-a717-73287b52cc9b', 1, 'CAT-01', 'Periodic', NULL, 1, 0, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(2, 'a65964de-b6e6-4baa-8954-df89c3f25239', 1, 'CAT-02', 'Brakes', NULL, 1, 0, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(3, '51e9f32b-5118-4020-bc2c-49e5b2fcec6a', 1, 'CAT-03', 'AC', NULL, 1, 0, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(4, '52c82ddc-c033-42eb-bbaf-d0c0cfdc8c1f', 1, 'CAT-04', 'Electrical', NULL, 1, 0, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(5, '00ca5ba6-09a1-4b07-8def-4af9bd6fd0b8', 1, 'CAT-05', 'Body', NULL, 1, 0, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(6, '160912a6-0183-428c-8a59-8b54c20d8412', 1, 'CAT-06', 'Engine', NULL, 1, 0, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(7, 'b6f6f5af-ebb3-49bb-8507-b1885d3b12f8', 1, 'CAT-07', 'Tyres', NULL, 1, 0, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(8, '21335226-9c97-4d25-9fe0-3bbc444a2109', 1, 'CAT-08', 'Detailing', NULL, 1, 0, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(9, 'f3e02240-68b8-4d58-a628-7a2d47bbb5e1', 1, 'CAT-09', 'Diagnostics', NULL, 1, 0, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(10, 'c64752bd-5b0d-4c48-b693-c4c3caf0dbfd', 1, 'CAT-10', 'Accessories', NULL, 1, 0, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `service_packages`
--

CREATE TABLE `service_packages` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(200) NOT NULL,
  `package_price` decimal(14,2) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `service_packages`
--

INSERT INTO `service_packages` (`id`, `uuid`, `tenant_id`, `code`, `name`, `package_price`, `is_active`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '5ce1c427-6549-4b2a-b656-8076cb31c38f', 1, 'PKG-BASIC', 'Basic Service Package', 2999.00, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `service_package_items`
--

CREATE TABLE `service_package_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `service_package_id` bigint(20) UNSIGNED NOT NULL,
  `service_id` bigint(20) UNSIGNED DEFAULT NULL,
  `qty` decimal(14,3) NOT NULL DEFAULT 1.000,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `service_package_items`
--

INSERT INTO `service_package_items` (`id`, `tenant_id`, `service_package_id`, `service_id`, `qty`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, 1.000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(2, 1, 1, 2, 1.000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(3, 1, 1, 3, 1.000, '2026-07-24 00:36:58', '2026-07-24 00:36:58');

-- --------------------------------------------------------

--
-- Table structure for table `sessions`
--

CREATE TABLE `sessions` (
  `id` varchar(255) NOT NULL,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` text DEFAULT NULL,
  `payload` longtext NOT NULL,
  `last_activity` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `staff_attendance`
--

CREATE TABLE `staff_attendance` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `staff_user_id` bigint(20) UNSIGNED NOT NULL,
  `attendance_date` date NOT NULL,
  `check_in_at` datetime DEFAULT NULL,
  `check_out_at` datetime DEFAULT NULL,
  `status` varchar(30) NOT NULL,
  `notes` text DEFAULT NULL,
  `recorded_by_staff_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `staff_attendance`
--

INSERT INTO `staff_attendance` (`id`, `uuid`, `tenant_id`, `branch_id`, `staff_user_id`, `attendance_date`, `check_in_at`, `check_out_at`, `status`, `notes`, `recorded_by_staff_user_id`, `created_at`, `updated_at`) VALUES
(1, 'dfed50fb-f967-434a-997a-c0bf08f14c3d', 1, 1, 1, '2026-07-24', '2026-07-24 09:05:00', '2026-07-24 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(2, 'a44b636c-2610-4887-8dc1-212819ad9dd9', 1, 1, 2, '2026-07-23', '2026-07-23 09:05:00', '2026-07-23 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(3, '84ba007a-3e70-4d08-96be-63d3ecad5337', 1, 1, 3, '2026-07-22', '2026-07-22 09:05:00', '2026-07-22 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(4, 'daf75296-b26f-49ea-84c9-d9de901b1572', 1, 1, 4, '2026-07-21', '2026-07-21 09:05:00', '2026-07-21 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(5, '7c42b6ac-4afc-4c3b-aaa9-de80718fe01b', 1, 1, 5, '2026-07-20', '2026-07-20 09:05:00', '2026-07-20 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(6, '20cae178-79e6-4585-b4fb-196a1d3f29da', 1, 1, 6, '2026-07-19', '2026-07-19 09:05:00', '2026-07-19 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(7, 'f1cb4915-fa02-466a-8387-421f587cd05f', 1, 1, 7, '2026-07-18', '2026-07-18 09:05:00', '2026-07-18 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(8, 'aaed6ff6-59e4-4571-9801-b92cf3ca1cc2', 1, 1, 8, '2026-07-17', '2026-07-17 09:05:00', '2026-07-17 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(9, '0412c732-0a4d-4b3b-8235-e2afb9036fed', 1, 1, 9, '2026-07-16', '2026-07-16 09:05:00', '2026-07-16 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(10, '44f0c671-cbc2-42fe-898e-23aaf5313430', 1, 1, 10, '2026-07-15', '2026-07-15 09:05:00', '2026-07-15 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(11, 'b300214f-1e60-4270-9f57-1f989cd1c01c', 1, 1, 11, '2026-07-14', '2026-07-14 09:05:00', '2026-07-14 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(12, '635cd671-7485-4641-9403-fd8e3f644e12', 1, 1, 12, '2026-07-13', '2026-07-13 09:05:00', '2026-07-13 18:10:00', 'present', NULL, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04');

-- --------------------------------------------------------

--
-- Table structure for table `staff_invites`
--

CREATE TABLE `staff_invites` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `email` varchar(191) NOT NULL,
  `token_hash` varchar(255) NOT NULL,
  `role_id` bigint(20) UNSIGNED DEFAULT NULL,
  `expires_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `accepted_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `staff_shifts`
--

CREATE TABLE `staff_shifts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `staff_user_id` bigint(20) UNSIGNED NOT NULL,
  `shift_date` date NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `break_minutes` smallint(5) UNSIGNED NOT NULL DEFAULT 0,
  `status` varchar(30) NOT NULL DEFAULT 'scheduled',
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `staff_shifts`
--

INSERT INTO `staff_shifts` (`id`, `uuid`, `tenant_id`, `branch_id`, `staff_user_id`, `shift_date`, `start_time`, `end_time`, `break_minutes`, `status`, `notes`, `created_at`, `updated_at`) VALUES
(1, 'd8d7d8ce-6901-4c57-b9fc-cc47138c157f', 1, 1, 1, '2026-07-24', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(2, '1b605d64-4c69-4a04-b8de-b6b364ad5a99', 1, 1, 2, '2026-07-25', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(3, '5fad05d8-f3b8-4f00-8d8b-ad1688d5a31c', 1, 1, 3, '2026-07-26', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(4, 'ac125372-ed8f-4044-ba8c-e76bc0881f71', 1, 1, 4, '2026-07-27', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(5, 'c4cbfdc8-af74-45d9-8b4c-beaebabff6e9', 1, 1, 5, '2026-07-28', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(6, 'de44a1cf-83a3-4711-96a5-eddf760346e2', 1, 1, 6, '2026-07-29', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(7, '8bee397a-8449-45c3-a0bf-fe25818e2f0f', 1, 1, 7, '2026-07-30', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(8, '3e916f4f-82b7-4e67-b77f-abdd6f1d495f', 1, 1, 8, '2026-07-31', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(9, '6160a63b-ddb9-4d9d-8450-d21e9e9839a5', 1, 1, 9, '2026-08-01', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(10, 'f6a38aed-8d40-4c2e-86e7-232b92e6d381', 1, 1, 10, '2026-08-02', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(11, '59979eea-7cdf-4ea6-90d1-5e670d96b191', 1, 1, 11, '2026-08-03', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(12, 'b9e661f8-5516-437e-a56d-2d8971ad2e81', 1, 1, 12, '2026-08-04', '09:00:00', '18:00:00', 60, 'scheduled', 'Demo shift', '2026-07-24 00:37:04', '2026-07-24 00:37:04');

-- --------------------------------------------------------

--
-- Table structure for table `staff_users`
--

CREATE TABLE `staff_users` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(150) NOT NULL,
  `email` varchar(191) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `password` varchar(255) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'invited',
  `default_branch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `last_login_at` timestamp NULL DEFAULT NULL,
  `remember_token` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `staff_users`
--

INSERT INTO `staff_users` (`id`, `uuid`, `tenant_id`, `name`, `email`, `phone`, `password`, `status`, `default_branch_id`, `last_login_at`, `remember_token`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '6f0e2051-d5be-4cb6-a84a-e6cf46a67c18', 1, 'Tenant Owner User', 'owner@demo.local', '9000052644', '$2y$12$dS1Pnn/u2qm1fYMbEo55LupexV0oAn2kuZ0aEwwhqgarZhlwLK0Ym', 'active', 1, NULL, NULL, '2026-07-24 00:36:52', '2026-07-24 00:36:52', NULL),
(2, '85c13299-1039-4c46-b2d9-cbf2a1ed6e1e', 1, 'Branch Manager User', 'branch.manager@demo.local', '9000047905', '$2y$12$zwe0Ro5aJa7bULhfu0IY8.EQ47h/reyEE3UvdImmy36FEn7IzBvQK', 'active', 1, NULL, NULL, '2026-07-24 00:36:52', '2026-07-24 00:36:52', NULL),
(3, '3988ae65-4243-47aa-87f9-9d1d86f172b3', 1, 'Service Advisor User', 'service.advisor@demo.local', '9000024737', '$2y$12$2cjgkCrzjSQOTlYUxpAwRuZKZnFoB3eGSoGQwbdMCeT10hHdS8sIq', 'active', 1, NULL, NULL, '2026-07-24 00:36:53', '2026-07-24 00:36:53', NULL),
(4, 'fa29a57f-2bdb-4f99-9161-f5d2279dbffe', 1, 'Technician User', 'technician@demo.local', '9000066404', '$2y$12$h/LkUFtbNgmoGFhM8QRuf.0K98HFXhmYCEooinHI24Gxrn61lgDXy', 'active', 1, NULL, NULL, '2026-07-24 00:36:53', '2026-07-24 00:36:53', NULL),
(5, '4fe705b5-54fe-480f-b82d-1e31e0b8d519', 1, 'Supervisor / QC User', 'supervisor@demo.local', '9000070411', '$2y$12$Vls2UwzFEM03Iwzm6IqwJuMTnjvdLyy8Q3lXe2g5my75sLqeaun5q', 'active', 1, NULL, NULL, '2026-07-24 00:36:54', '2026-07-24 00:36:54', NULL),
(6, '40822aa5-9af5-4381-beea-c80fa3f9c12c', 1, 'Store Manager User', 'store.manager@demo.local', '9000072405', '$2y$12$i/Qar6xZIG7nrZAKLe2PyeBM00MSoPvIwvYCj2RN4TsNfo.by4J2q', 'active', 1, NULL, NULL, '2026-07-24 00:36:54', '2026-07-24 00:36:54', NULL),
(7, '59ee9615-dd5a-441e-bea1-b38cc3260683', 1, 'Cashier User', 'cashier@demo.local', '9000081379', '$2y$12$PpjWxWdvBtV7gHlSuXQ0Y..zSuNHDwOi4E4Q0oRuI5ZN5WlWbW.9m', 'active', 1, NULL, NULL, '2026-07-24 00:36:55', '2026-07-24 00:36:55', NULL),
(8, '0499d13e-d8ba-4793-80ea-a6fafe2aa058', 1, 'Accountant User', 'accountant@demo.local', '9000026618', '$2y$12$E7LJo09Vqd0x8hH.qYP3zek0IW1UCdtweQJsXdx0egBGM375n3LlK', 'active', 1, NULL, NULL, '2026-07-24 00:36:55', '2026-07-24 00:36:55', NULL),
(9, 'a7c4e5f1-ee1b-44a0-b8dc-7bc2b7b337db', 1, 'Receptionist User', 'receptionist@demo.local', '9000079634', '$2y$12$AgP0/Jhf4JHx7BoD.7SNwuhgv.yuTGbJ54oGiylpoisR3MnN/2jLK', 'active', 1, NULL, NULL, '2026-07-24 00:36:55', '2026-07-24 00:36:55', NULL),
(10, '0ca86890-b4ec-4947-8a89-7c0b1789268a', 1, 'Read-Only Auditor User', 'auditor@demo.local', '9000038686', '$2y$12$EVl7eVzy9oJiSslFhwTCL.iFqb.H1mVYfJR6XVPxdinAf2BDK3E7O', 'active', 1, NULL, NULL, '2026-07-24 00:36:56', '2026-07-24 00:36:56', NULL),
(11, '7dfeab6a-775d-403e-a2d0-2d398282f87a', 1, 'Quality Inspector User', 'quality.inspector@demo.local', '9000035068', '$2y$12$wYVI3c7y5dg6FsoRUu2LQunSI0RIIZr84nmbA4agdzSpfrhiaQwr.', 'active', 1, NULL, NULL, '2026-07-24 00:36:56', '2026-07-24 00:36:56', NULL),
(12, '705d7948-a0ae-47b7-b365-f28b410a616a', 1, 'Purchase Manager User', 'purchase.manager@demo.local', '9000047336', '$2y$12$7.JHmki/27jOAPvEeBoiqulyx7jWIt4zZB3BRQYOflOcFETTY7hYW', 'active', 1, NULL, NULL, '2026-07-24 00:36:57', '2026-07-24 00:36:57', NULL),
(13, '7a3e5208-26ec-4bce-abfa-a441c3e146f2', 1, 'Fleet Manager User', 'fleet.manager@demo.local', '9000090367', '$2y$12$EG8FdVRKmf0Ymk5IWXB24Ote4S4pLbEBQIYVET.Psl/JbOm1LOsBi', 'active', 1, NULL, NULL, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(14, 'ddd7de65-d4e2-4520-a5e0-d11176028f5b', 1, 'Customer Support Executive User', 'support.executive@demo.local', '9000022755', '$2y$12$bybyi.Tk071XZnOqtu2FPOgEjITX77ZvVuD4GIkET0Nnk/7GO88kC', 'active', 1, NULL, NULL, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `staff_user_role`
--

CREATE TABLE `staff_user_role` (
  `staff_user_id` bigint(20) UNSIGNED NOT NULL,
  `role_id` bigint(20) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `staff_user_role`
--

INSERT INTO `staff_user_role` (`staff_user_id`, `role_id`) VALUES
(1, 1),
(2, 2),
(3, 3),
(4, 4),
(5, 5),
(6, 6),
(7, 7),
(8, 8),
(9, 9),
(10, 10),
(11, 13),
(12, 14),
(13, 15),
(14, 16);

-- --------------------------------------------------------

--
-- Table structure for table `stock_balances`
--

CREATE TABLE `stock_balances` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `part_id` bigint(20) UNSIGNED NOT NULL,
  `qty_on_hand` decimal(14,3) NOT NULL DEFAULT 0.000,
  `avg_unit_cost` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `stock_balances`
--

INSERT INTO `stock_balances` (`id`, `tenant_id`, `branch_id`, `part_id`, `qty_on_hand`, `avg_unit_cost`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 1, 10.000, 1540.0000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(2, 1, 1, 2, 11.000, 1260.0000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(3, 1, 1, 3, 12.000, 980.0000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(4, 1, 1, 4, 13.000, 315.0000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(5, 1, 1, 5, 14.000, 245.0000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(6, 1, 1, 6, 15.000, 3640.0000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(7, 1, 1, 7, 16.000, 455.0000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(8, 1, 1, 8, 17.000, 559.3000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(9, 1, 1, 9, 18.000, 476.0000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(10, 1, 1, 10, 19.000, 840.0000, '2026-07-24 00:36:58', '2026-07-24 00:36:58'),
(11, 1, 1, 11, 20.000, 3150.0000, '2026-07-24 00:36:59', '2026-07-24 00:36:59'),
(12, 1, 1, 12, 21.000, 2240.0000, '2026-07-24 00:36:59', '2026-07-24 00:36:59');

-- --------------------------------------------------------

--
-- Table structure for table `stock_movements`
--

CREATE TABLE `stock_movements` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `part_id` bigint(20) UNSIGNED NOT NULL,
  `movement_type` varchar(30) NOT NULL,
  `qty` decimal(14,3) NOT NULL,
  `unit_cost` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `balance_after` decimal(14,3) NOT NULL DEFAULT 0.000,
  `work_order_id` bigint(20) UNSIGNED DEFAULT NULL,
  `work_order_line_id` bigint(20) UNSIGNED DEFAULT NULL,
  `reason_code` varchar(50) DEFAULT NULL,
  `note` varchar(255) DEFAULT NULL,
  `occurred_at` datetime NOT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `subscription_coupons`
--

CREATE TABLE `subscription_coupons` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `discount_type` varchar(20) NOT NULL DEFAULT 'percent',
  `discount_value` decimal(12,2) NOT NULL,
  `currency_code` char(3) NOT NULL DEFAULT 'INR',
  `max_redemptions` int(10) UNSIGNED DEFAULT NULL,
  `times_redeemed` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `min_amount` decimal(12,2) DEFAULT NULL,
  `plan_codes` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`plan_codes`)),
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `starts_at` timestamp NULL DEFAULT NULL,
  `ends_at` timestamp NULL DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `subscription_coupons`
--

INSERT INTO `subscription_coupons` (`id`, `uuid`, `code`, `name`, `description`, `discount_type`, `discount_value`, `currency_code`, `max_redemptions`, `times_redeemed`, `min_amount`, `plan_codes`, `is_active`, `starts_at`, `ends_at`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '9263f038-9650-46be-8a83-639997e4084b', 'WELCOME10', 'WELCOME10 coupon', NULL, 'percent', 5.00, 'INR', 100, 0, NULL, NULL, 1, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(2, '71fd5d68-186a-4ba6-99f5-bf91b37d8345', 'GROW20', 'GROW20 coupon', NULL, 'percent', 6.00, 'INR', 100, 1, NULL, NULL, 1, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(3, '39f750d4-0514-4366-be11-7043e0125617', 'ANNUAL15', 'ANNUAL15 coupon', NULL, 'percent', 7.00, 'INR', 100, 2, NULL, NULL, 1, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(4, '9cf71c5b-6ed3-47cf-9a55-6304f31b4da7', 'TRY5', 'TRY5 coupon', NULL, 'percent', 8.00, 'INR', 100, 3, NULL, NULL, 1, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(5, 'db9c8120-6923-4089-97ca-1584052fc5ab', 'LOYAL25', 'LOYAL25 coupon', NULL, 'percent', 9.00, 'INR', 100, 4, NULL, NULL, 1, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(6, '15cad5f1-c6fb-4fec-8416-9c0d779979a0', 'FLASH12', 'FLASH12 coupon', NULL, 'percent', 10.00, 'INR', 100, 5, NULL, NULL, 1, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(7, '6a76ef0e-ff18-4eac-830b-1158905de99f', 'TEAM8', 'TEAM8 coupon', NULL, 'percent', 11.00, 'INR', 100, 6, NULL, NULL, 1, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(8, '430232aa-bfc7-4c6a-a6f0-4ddd613fc423', 'VIP30', 'VIP30 coupon', NULL, 'percent', 12.00, 'INR', 100, 7, NULL, NULL, 1, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(9, '0faf035c-4706-43bc-b48a-599d1c7c0585', 'SAVE18', 'SAVE18 coupon', NULL, 'percent', 13.00, 'INR', 100, 8, NULL, NULL, 1, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(10, '5858c4ba-1a05-49a0-82cb-a5b7dfaa0e22', 'BOOST22', 'BOOST22 coupon', NULL, 'percent', 14.00, 'INR', 100, 9, NULL, NULL, 1, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `subscription_invoices`
--

CREATE TABLE `subscription_invoices` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `invoice_number` varchar(40) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `plan_id` bigint(20) UNSIGNED DEFAULT NULL,
  `plan_code` varchar(50) DEFAULT NULL,
  `plan_name` varchar(100) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'issued',
  `period_start` date NOT NULL,
  `period_end` date NOT NULL,
  `invoice_date` date NOT NULL,
  `due_date` date NOT NULL,
  `currency_code` char(3) NOT NULL DEFAULT 'INR',
  `subtotal` decimal(12,2) NOT NULL DEFAULT 0.00,
  `tax_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `total` decimal(12,2) NOT NULL DEFAULT 0.00,
  `amount_paid` decimal(12,2) NOT NULL DEFAULT 0.00,
  `amount_due` decimal(12,2) NOT NULL DEFAULT 0.00,
  `line_description` varchar(255) DEFAULT NULL,
  `billing_name` varchar(255) DEFAULT NULL,
  `billing_email` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `paid_at` timestamp NULL DEFAULT NULL,
  `voided_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `subscription_invoices`
--

INSERT INTO `subscription_invoices` (`id`, `uuid`, `invoice_number`, `tenant_id`, `plan_id`, `plan_code`, `plan_name`, `status`, `period_start`, `period_end`, `invoice_date`, `due_date`, `currency_code`, `subtotal`, `tax_amount`, `total`, `amount_paid`, `amount_due`, `line_description`, `billing_name`, `billing_email`, `notes`, `paid_at`, `voided_at`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '915e52ef-2bfe-492b-b085-92998b2ee565', 'SUB-INV-001', 1, 2, 'growth', 'Growth', 'paid', '2025-10-01', '2025-10-31', '2025-10-24', '2025-10-31', 'INR', 4999.00, 900.00, 5899.00, 5899.00, 0.00, 'Growth plan subscription', 'Demo Garage Pvt Ltd', NULL, NULL, '2025-10-27 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(2, '556382ec-6e42-4502-b36c-7767339dd98e', 'SUB-INV-002', 1, 2, 'growth', 'Growth', 'paid', '2025-11-01', '2025-11-30', '2025-11-24', '2025-12-01', 'INR', 4999.00, 900.00, 5899.00, 5899.00, 0.00, 'Growth plan subscription', 'Demo Garage Pvt Ltd', NULL, NULL, '2025-11-27 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(3, 'ef5b34fe-f963-48e3-a217-db16692d688f', 'SUB-INV-003', 1, 2, 'growth', 'Growth', 'paid', '2025-12-01', '2025-12-31', '2025-12-24', '2025-12-31', 'INR', 4999.00, 900.00, 5899.00, 5899.00, 0.00, 'Growth plan subscription', 'Demo Garage Pvt Ltd', NULL, NULL, '2025-12-27 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(4, 'bc54df40-fd52-41a5-bacf-a1cc2b86a2ad', 'SUB-INV-004', 1, 2, 'growth', 'Growth', 'paid', '2026-01-01', '2026-01-31', '2026-01-24', '2026-01-31', 'INR', 4999.00, 900.00, 5899.00, 5899.00, 0.00, 'Growth plan subscription', 'Demo Garage Pvt Ltd', NULL, NULL, '2026-01-27 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(5, 'dedca6a8-613a-4a20-851a-5875f7dc778e', 'SUB-INV-005', 1, 2, 'growth', 'Growth', 'paid', '2026-02-01', '2026-02-28', '2026-02-24', '2026-03-03', 'INR', 4999.00, 900.00, 5899.00, 5899.00, 0.00, 'Growth plan subscription', 'Demo Garage Pvt Ltd', NULL, NULL, '2026-02-27 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(6, 'f48d704d-efac-4553-a4a2-af7c1abe482a', 'SUB-INV-006', 1, 2, 'growth', 'Growth', 'paid', '2026-03-01', '2026-03-31', '2026-03-24', '2026-03-31', 'INR', 4999.00, 900.00, 5899.00, 5899.00, 0.00, 'Growth plan subscription', 'Demo Garage Pvt Ltd', NULL, NULL, '2026-03-27 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(7, '61367022-d734-4925-a203-62ee3b69abd8', 'SUB-INV-007', 1, 2, 'growth', 'Growth', 'paid', '2026-04-01', '2026-04-30', '2026-04-24', '2026-05-01', 'INR', 4999.00, 900.00, 5899.00, 5899.00, 0.00, 'Growth plan subscription', 'Demo Garage Pvt Ltd', NULL, NULL, '2026-04-27 00:37:05', NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(8, '8e2a6045-8fa8-46a0-8803-e997872c4f25', 'SUB-INV-008', 1, 2, 'growth', 'Growth', 'issued', '2026-05-01', '2026-05-31', '2026-05-24', '2026-05-31', 'INR', 4999.00, 900.00, 5899.00, 0.00, 5899.00, 'Growth plan subscription', 'Demo Garage Pvt Ltd', NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(9, 'f0d6a68d-7c4d-441f-93af-23ed4fdbb6da', 'SUB-INV-009', 1, 2, 'growth', 'Growth', 'issued', '2026-06-01', '2026-06-30', '2026-06-24', '2026-07-01', 'INR', 4999.00, 900.00, 5899.00, 0.00, 5899.00, 'Growth plan subscription', 'Demo Garage Pvt Ltd', NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(10, '43534925-157e-46a8-9d82-f931afbc05c7', 'SUB-INV-010', 1, 2, 'growth', 'Growth', 'issued', '2026-07-01', '2026-07-31', '2026-07-24', '2026-07-31', 'INR', 4999.00, 900.00, 5899.00, 0.00, 5899.00, 'Growth plan subscription', 'Demo Garage Pvt Ltd', NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `subscription_payments`
--

CREATE TABLE `subscription_payments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `receipt_number` varchar(40) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `subscription_invoice_id` bigint(20) UNSIGNED DEFAULT NULL,
  `amount` decimal(12,2) NOT NULL,
  `currency_code` char(3) NOT NULL DEFAULT 'INR',
  `method` varchar(40) NOT NULL DEFAULT 'bank_transfer',
  `reference_no` varchar(120) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'completed',
  `paid_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `received_by` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `refunded_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `subscription_payments`
--

INSERT INTO `subscription_payments` (`id`, `uuid`, `receipt_number`, `tenant_id`, `subscription_invoice_id`, `amount`, `currency_code`, `method`, `reference_no`, `status`, `paid_at`, `received_by`, `notes`, `refunded_at`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '274280b9-a15a-4723-8871-590ca99b6bc5', 'SUB-RCP-1', 1, 1, 5899.00, 'INR', 'upi', 'rzp_demo_1', 'completed', '2025-10-27 00:37:05', NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(2, 'd0f8da70-366b-4b4f-8439-cc380e7bc736', 'SUB-RCP-2', 1, 2, 5899.00, 'INR', 'upi', 'rzp_demo_2', 'completed', '2025-11-27 00:37:05', NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(3, '21c4644d-533d-4a94-a581-47f855acb096', 'SUB-RCP-3', 1, 3, 5899.00, 'INR', 'upi', 'rzp_demo_3', 'completed', '2025-12-27 00:37:05', NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(4, '06d875c3-07fc-4480-bc02-cf0ad9d56ef0', 'SUB-RCP-4', 1, 4, 5899.00, 'INR', 'upi', 'rzp_demo_4', 'completed', '2026-01-27 00:37:05', NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(5, '47f34dda-ff11-412e-a9ce-b20b24831dbd', 'SUB-RCP-5', 1, 5, 5899.00, 'INR', 'upi', 'rzp_demo_5', 'completed', '2026-02-27 00:37:05', NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(6, '52b623e5-07db-4490-8c73-8e2f28d2e4a8', 'SUB-RCP-6', 1, 6, 5899.00, 'INR', 'upi', 'rzp_demo_6', 'completed', '2026-03-27 00:37:05', NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(7, 'f622caf6-2690-4205-90e5-636427b131b2', 'SUB-RCP-7', 1, 7, 5899.00, 'INR', 'upi', 'rzp_demo_7', 'completed', '2026-04-27 00:37:05', NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `subscription_tax_rates`
--

CREATE TABLE `subscription_tax_rates` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `tax_type` varchar(30) NOT NULL DEFAULT 'gst',
  `rate_percent` decimal(8,4) NOT NULL,
  `is_inclusive` tinyint(1) NOT NULL DEFAULT 0,
  `currency_code` char(3) NOT NULL DEFAULT 'INR',
  `country_code` varchar(2) DEFAULT NULL,
  `region` varchar(100) DEFAULT NULL,
  `plan_codes` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`plan_codes`)),
  `is_default` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `subscription_tax_rates`
--

INSERT INTO `subscription_tax_rates` (`id`, `uuid`, `code`, `name`, `description`, `tax_type`, `rate_percent`, `is_inclusive`, `currency_code`, `country_code`, `region`, `plan_codes`, `is_default`, `is_active`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '391882a0-fe42-4df1-aa15-5da4ecfca743', 'IGST18', 'IGST18 rate', NULL, 'gst', 18.0000, 0, 'INR', 'IN', NULL, NULL, 1, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(2, 'b591b4ee-c365-4719-94f6-c9e48e6196f6', 'CGST9', 'CGST9 rate', NULL, 'gst', 9.0000, 0, 'INR', 'IN', NULL, NULL, 0, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(3, 'f13a260e-4a12-426f-8290-6a86854d0c2b', 'SGST9', 'SGST9 rate', NULL, 'gst', 9.0000, 0, 'INR', 'IN', NULL, NULL, 0, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(4, 'f2a40749-729a-4d81-b5e8-1ffae976c8d5', 'IGST12', 'IGST12 rate', NULL, 'gst', 12.0000, 0, 'INR', 'IN', NULL, NULL, 0, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(5, '6fd815ec-eff5-49ff-91ba-19d7f19ddcd9', 'CGST6', 'CGST6 rate', NULL, 'gst', 6.0000, 0, 'INR', 'IN', NULL, NULL, 0, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(6, '30513846-02b3-401f-a8c4-b9f084b6cc2e', 'SGST6', 'SGST6 rate', NULL, 'gst', 6.0000, 0, 'INR', 'IN', NULL, NULL, 0, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(7, '4bfe0639-a697-409a-8eaa-12f4a3f955fd', 'IGST5', 'IGST5 rate', NULL, 'gst', 5.0000, 0, 'INR', 'IN', NULL, NULL, 0, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(8, '99e3960e-d558-491e-a57e-ecb73cf646ad', 'NIL', 'NIL rate', NULL, 'gst', 0.0000, 0, 'INR', 'IN', NULL, NULL, 0, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(9, 'd5e6e599-a13e-42f2-a0d0-834e290df00c', 'CESS1', 'CESS1 rate', NULL, 'gst', 1.0000, 0, 'INR', 'IN', NULL, NULL, 0, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(10, '4b33af9a-e27b-406f-aabd-47090956e00a', 'CESS2', 'CESS2 rate', NULL, 'gst', 2.0000, 0, 'INR', 'IN', NULL, NULL, 0, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `suppliers`
--

CREATE TABLE `suppliers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) DEFAULT NULL,
  `name` varchar(200) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `email` varchar(191) DEFAULT NULL,
  `gstin` varchar(20) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `suppliers`
--

INSERT INTO `suppliers` (`id`, `uuid`, `tenant_id`, `code`, `name`, `phone`, `email`, `gstin`, `address`, `is_active`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '20cf0368-5a0d-45a5-a0eb-50a180a73490', 1, 'SUP-001', 'Auto Parts Supplier 1', '022-5000001', 'supplier1@parts.local', '27AAAAA0001Z1Z1', 'Industrial Area 1, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(2, '2faa9bb0-49ad-4fe6-848c-d02ba7bda337', 1, 'SUP-002', 'Auto Parts Supplier 2', '022-5000002', 'supplier2@parts.local', '27AAAAA0002Z1Z2', 'Industrial Area 2, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(3, '6b8da9dd-dc93-4d03-a620-ea9e0a32490f', 1, 'SUP-003', 'Auto Parts Supplier 3', '022-5000003', 'supplier3@parts.local', '27AAAAA0003Z1Z3', 'Industrial Area 3, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(4, '7b0efd28-c27b-4c14-9268-2f3a109a8ee7', 1, 'SUP-004', 'Auto Parts Supplier 4', '022-5000004', 'supplier4@parts.local', '27AAAAA0004Z1Z4', 'Industrial Area 4, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(5, '58611f4f-f7e6-45f3-bb98-7d20966eff54', 1, 'SUP-005', 'Auto Parts Supplier 5', '022-5000005', 'supplier5@parts.local', '27AAAAA0005Z1Z5', 'Industrial Area 5, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(6, 'abe594d8-da1e-4077-b691-791984f61895', 1, 'SUP-006', 'Auto Parts Supplier 6', '022-5000006', 'supplier6@parts.local', '27AAAAA0006Z1Z6', 'Industrial Area 6, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(7, 'cf21d6de-dcf7-423f-aa97-edd97fada842', 1, 'SUP-007', 'Auto Parts Supplier 7', '022-5000007', 'supplier7@parts.local', '27AAAAA0007Z1Z7', 'Industrial Area 7, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(8, '135ba6fa-7e5a-4f38-92e4-e638cf178f8d', 1, 'SUP-008', 'Auto Parts Supplier 8', '022-5000008', 'supplier8@parts.local', '27AAAAA0008Z1Z8', 'Industrial Area 8, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(9, '09ffa323-eb41-4412-93fd-e4eec2c581ef', 1, 'SUP-009', 'Auto Parts Supplier 9', '022-5000009', 'supplier9@parts.local', '27AAAAA0009Z1Z9', 'Industrial Area 9, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(10, 'd22fe512-192a-4862-bee3-ec5aa0c54ed2', 1, 'SUP-010', 'Auto Parts Supplier 10', '022-5000010', 'supplier10@parts.local', '27AAAAA0010Z1Z10', 'Industrial Area 10, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(11, '1f2aa7bb-0e28-4e9e-a2c9-98f56fed826b', 1, 'SUP-011', 'Auto Parts Supplier 11', '022-5000011', 'supplier11@parts.local', '27AAAAA0011Z1Z11', 'Industrial Area 11, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(12, '68129c1a-d9ed-4ebb-8f82-26fa0d8bda61', 1, 'SUP-012', 'Auto Parts Supplier 12', '022-5000012', 'supplier12@parts.local', '27AAAAA0012Z1Z12', 'Industrial Area 12, Mumbai', 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `supplier_payments`
--

CREATE TABLE `supplier_payments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `supplier_id` bigint(20) UNSIGNED NOT NULL,
  `purchase_order_id` bigint(20) UNSIGNED DEFAULT NULL,
  `payment_number` varchar(40) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'posted',
  `method` varchar(30) NOT NULL DEFAULT 'bank_transfer',
  `amount` decimal(14,2) NOT NULL,
  `payment_date` date NOT NULL,
  `reference_no` varchar(100) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_by` bigint(20) UNSIGNED DEFAULT NULL,
  `voided_at` datetime DEFAULT NULL,
  `voided_by` bigint(20) UNSIGNED DEFAULT NULL,
  `void_reason` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `supplier_payments`
--

INSERT INTO `supplier_payments` (`id`, `uuid`, `tenant_id`, `branch_id`, `supplier_id`, `purchase_order_id`, `payment_number`, `status`, `method`, `amount`, `payment_date`, `reference_no`, `notes`, `created_by`, `voided_at`, `voided_by`, `void_reason`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, 'a4b6259b-b068-4ab5-87d8-d01ff499304b', 1, 1, 1, NULL, 'SPAY-0001', 'recorded', 'bank_transfer', 2100.00, '2026-07-23', 'NEFT-1', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(2, 'e0f8a883-a51a-4cd3-a2f8-34cf98ed31d4', 1, 1, 2, NULL, 'SPAY-0002', 'recorded', 'bank_transfer', 2200.00, '2026-07-22', 'NEFT-2', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(3, '89c4fdb5-3f47-4412-ad5b-944d04485065', 1, 1, 3, NULL, 'SPAY-0003', 'recorded', 'bank_transfer', 2300.00, '2026-07-21', 'NEFT-3', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(4, 'aa2e45d3-b057-4d80-9a1c-d5031beb06dc', 1, 1, 4, NULL, 'SPAY-0004', 'recorded', 'bank_transfer', 2400.00, '2026-07-20', 'NEFT-4', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(5, 'c62ea0a5-98d0-458a-a467-4634b5453a95', 1, 1, 5, NULL, 'SPAY-0005', 'recorded', 'bank_transfer', 2500.00, '2026-07-19', 'NEFT-5', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(6, '5c7e9b6b-1b40-47b2-8d86-ac20db30c92d', 1, 1, 6, NULL, 'SPAY-0006', 'recorded', 'bank_transfer', 2600.00, '2026-07-18', 'NEFT-6', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(7, '748b849f-174e-495d-b937-7ac37aaccdb2', 1, 1, 7, NULL, 'SPAY-0007', 'recorded', 'bank_transfer', 2700.00, '2026-07-17', 'NEFT-7', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(8, '3fb14ea9-0833-4823-b1ee-b91e5fcff973', 1, 1, 8, NULL, 'SPAY-0008', 'recorded', 'bank_transfer', 2800.00, '2026-07-16', 'NEFT-8', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(9, 'acc75d07-e223-4caf-96ba-7f2fe9164b3b', 1, 1, 9, NULL, 'SPAY-0009', 'recorded', 'bank_transfer', 2900.00, '2026-07-15', 'NEFT-9', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(10, 'cdecaaca-8796-4012-b1f6-8312b709a7d3', 1, 1, 10, NULL, 'SPAY-0010', 'recorded', 'bank_transfer', 3000.00, '2026-07-14', 'NEFT-10', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(11, '6dfc2c6a-16b9-44f0-87c0-4fee5010d7c0', 1, 1, 11, NULL, 'SPAY-0011', 'recorded', 'bank_transfer', 3100.00, '2026-07-13', 'NEFT-11', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(12, '3384747b-c1be-48ea-b100-0145fcd041ab', 1, 1, 12, NULL, 'SPAY-0012', 'recorded', 'bank_transfer', 3200.00, '2026-07-12', 'NEFT-12', 'Advance / settlement', 1, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `tax_rates`
--

CREATE TABLE `tax_rates` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(30) NOT NULL,
  `name` varchar(100) NOT NULL,
  `rate_percent` decimal(8,4) NOT NULL,
  `is_inclusive` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `tax_rates`
--

INSERT INTO `tax_rates` (`id`, `uuid`, `tenant_id`, `code`, `name`, `rate_percent`, `is_inclusive`, `is_active`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '4e61a0c5-8d34-428f-96c7-0b5087fea0e5', 1, 'GST18', 'GST 18%', 18.0000, 0, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL),
(2, 'ed02663f-f69f-4afc-ab6f-37fda06e66f4', 1, 'GST5', 'GST 5%', 5.0000, 0, 1, '2026-07-24 00:36:58', '2026-07-24 00:36:58', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `tenants`
--

CREATE TABLE `tenants` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `slug` varchar(63) NOT NULL,
  `legal_name` varchar(255) NOT NULL,
  `trade_name` varchar(255) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'trial',
  `plan_id` bigint(20) UNSIGNED NOT NULL,
  `timezone` varchar(64) NOT NULL DEFAULT 'UTC',
  `currency_code` char(3) NOT NULL DEFAULT 'INR',
  `locale` varchar(20) NOT NULL DEFAULT 'en',
  `tax_id` varchar(100) DEFAULT NULL,
  `logo_file_id` bigint(20) UNSIGNED DEFAULT NULL,
  `trial_ends_at` timestamp NULL DEFAULT NULL,
  `suspended_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `tenants`
--

INSERT INTO `tenants` (`id`, `uuid`, `slug`, `legal_name`, `trade_name`, `status`, `plan_id`, `timezone`, `currency_code`, `locale`, `tax_id`, `logo_file_id`, `trial_ends_at`, `suspended_at`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '1d8e860e-abf6-4b7f-a3d3-c977e2d7207b', 'demo', 'Demo Garage Pvt Ltd', 'Demo Garage', 'active', 2, 'Asia/Kolkata', 'INR', 'en', NULL, NULL, NULL, NULL, '2026-07-24 00:36:50', '2026-07-24 00:36:50', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `tenant_settings`
--

CREATE TABLE `tenant_settings` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `key` varchar(100) NOT NULL,
  `value_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`value_json`)),
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `tenant_settings`
--

INSERT INTO `tenant_settings` (`id`, `tenant_id`, `key`, `value_json`, `created_at`, `updated_at`) VALUES
(1, 1, 'qc.mandatory', 'true', '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(2, 1, 'inventory.allow_negative_stock', 'false', '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(3, 1, 'appointments.auto_confirm', 'false', '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(4, 1, 'estimates.reapproval_threshold_percent', '10', '2026-07-24 00:36:50', '2026-07-24 00:36:50'),
(5, 1, 'tax.inclusive', 'false', '2026-07-24 00:36:50', '2026-07-24 00:36:50');

-- --------------------------------------------------------

--
-- Table structure for table `tenant_subscriptions`
--

CREATE TABLE `tenant_subscriptions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `plan_id` bigint(20) UNSIGNED NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'active',
  `starts_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `ends_at` timestamp NULL DEFAULT NULL,
  `renews_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `vehicles`
--

CREATE TABLE `vehicles` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `plate_no` varchar(30) NOT NULL,
  `plate_no_normalized` varchar(30) NOT NULL,
  `vin` varchar(32) DEFAULT NULL,
  `make` varchar(80) DEFAULT NULL,
  `model` varchar(80) DEFAULT NULL,
  `year` smallint(5) UNSIGNED DEFAULT NULL,
  `color` varchar(50) DEFAULT NULL,
  `fuel_type` varchar(20) DEFAULT NULL,
  `odometer_unit` varchar(10) NOT NULL DEFAULT 'km',
  `last_odometer` decimal(12,1) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `fleet_unit_code` varchar(40) DEFAULT NULL,
  `fleet_status` varchar(20) DEFAULT NULL,
  `assigned_driver` varchar(150) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `vehicles`
--

INSERT INTO `vehicles` (`id`, `uuid`, `tenant_id`, `customer_id`, `plate_no`, `plate_no_normalized`, `vin`, `make`, `model`, `year`, `color`, `fuel_type`, `odometer_unit`, `last_odometer`, `notes`, `fleet_unit_code`, `fleet_status`, `assigned_driver`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '8fa5c07e-4fe3-4d2d-824d-20bd3358e8df', 1, 1, 'MH12AD1001', 'MH12AD1001', NULL, 'Honda', 'City', 2017, 'Silver', 'petrol', 'km', 9500.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(2, '6865b464-7388-4fe6-9ce9-5840468bdfd0', 1, 2, 'MH12BG1002', 'MH12BG1002', NULL, 'Maruti', 'Swift', 2018, 'White', 'petrol', 'km', 11000.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(3, '88dc0752-5868-4ee4-a572-9a5128a79dad', 1, 3, 'MH12CJ1003', 'MH12CJ1003', NULL, 'Hyundai', 'Creta', 2019, 'Black', 'diesel', 'km', 12500.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(4, 'd98fcc30-7563-45fa-abfd-3aaef0c2b25c', 1, 4, 'MH12DM1004', 'MH12DM1004', NULL, 'Tata', 'Nexon', 2020, 'Red', 'petrol', 'km', 14000.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(5, 'b0414f62-16ac-4e97-95f7-2aa78e8295f6', 1, 5, 'MH12EP1005', 'MH12EP1005', NULL, 'Toyota', 'Innova', 2021, 'Blue', 'petrol', 'km', 15500.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(6, '5077a093-a2aa-4033-8aae-073496917cac', 1, 6, 'MH12FS1006', 'MH12FS1006', NULL, 'Mahindra', 'XUV700', 2022, 'Silver', 'diesel', 'km', 17000.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(7, 'b2d0cdca-9fb9-450d-948b-779906432ecb', 1, 7, 'MH12GV1007', 'MH12GV1007', NULL, 'Kia', 'Seltos', 2023, 'White', 'petrol', 'km', 18500.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(8, 'aa8435f4-6133-48b2-847e-eafb51d179e5', 1, 8, 'MH12HY1008', 'MH12HY1008', NULL, 'VW', 'Polo', 2016, 'Black', 'petrol', 'km', 20000.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(9, '4f44e220-013f-4868-816e-a8d593ac0469', 1, 9, 'MH12IB1009', 'MH12IB1009', NULL, 'Skoda', 'Slavia', 2017, 'Red', 'diesel', 'km', 21500.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(10, '21c897e6-edad-4a8a-b147-1ea0f723e29b', 1, 10, 'MH12JE1010', 'MH12JE1010', NULL, 'Renault', 'Kiger', 2018, 'Blue', 'petrol', 'km', 23000.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(11, '967545b9-4405-4ae8-82cb-f50307795a50', 1, 11, 'MH12KH1011', 'MH12KH1011', NULL, 'MG', 'Astor', 2019, 'Silver', 'petrol', 'km', 24500.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(12, 'ca6eb449-7427-4422-810c-05d1b7c7f2b1', 1, 12, 'MH12LK1012', 'MH12LK1012', NULL, 'Nissan', 'Magnite', 2020, 'White', 'diesel', 'km', 26000.0, NULL, NULL, NULL, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `vehicle_documents`
--

CREATE TABLE `vehicle_documents` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `vehicle_id` bigint(20) UNSIGNED NOT NULL,
  `doc_type` varchar(40) NOT NULL,
  `title` varchar(150) NOT NULL,
  `document_number` varchar(100) DEFAULT NULL,
  `issued_on` date DEFAULT NULL,
  `expires_on` date DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `disk` varchar(30) NOT NULL DEFAULT 'local',
  `path` varchar(500) NOT NULL,
  `original_name` varchar(255) NOT NULL,
  `mime_type` varchar(100) NOT NULL,
  `size_bytes` bigint(20) UNSIGNED NOT NULL,
  `uploaded_by_staff_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `vehicle_documents`
--

INSERT INTO `vehicle_documents` (`id`, `uuid`, `tenant_id`, `vehicle_id`, `doc_type`, `title`, `document_number`, `issued_on`, `expires_on`, `notes`, `disk`, `path`, `original_name`, `mime_type`, `size_bytes`, `uploaded_by_staff_user_id`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '1e26ade6-2af3-4afd-8aba-b7d77b0d858e', 1, 1, 'insurance', 'Insurance policy', 'INS-1-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-1.pdf', 'insurance-1.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(2, '5680650e-207d-4cfe-81db-250e3cdd2ce8', 1, 2, 'insurance', 'Insurance policy', 'INS-2-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-2.pdf', 'insurance-2.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(3, 'c3bf859b-c6dd-4648-8e37-62774861928f', 1, 3, 'insurance', 'Insurance policy', 'INS-3-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-3.pdf', 'insurance-3.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(4, '92a64ad1-32c7-45ab-8831-f645cee7e587', 1, 4, 'insurance', 'Insurance policy', 'INS-4-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-4.pdf', 'insurance-4.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(5, '35257a73-b4b1-4ebd-b465-4c0644dacff5', 1, 5, 'insurance', 'Insurance policy', 'INS-5-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-5.pdf', 'insurance-5.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(6, '4695f796-abfe-4259-8b3e-4476b1f92b60', 1, 6, 'insurance', 'Insurance policy', 'INS-6-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-6.pdf', 'insurance-6.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(7, '1e315668-253b-433c-8871-ab2fcbb857f9', 1, 7, 'insurance', 'Insurance policy', 'INS-7-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-7.pdf', 'insurance-7.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(8, '0c3c969c-374e-4d9e-b1a7-4cd58fe52e71', 1, 8, 'insurance', 'Insurance policy', 'INS-8-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-8.pdf', 'insurance-8.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(9, '7cb713bd-ba8e-40a0-bb6e-d8b26112d57b', 1, 9, 'insurance', 'Insurance policy', 'INS-9-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-9.pdf', 'insurance-9.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(10, '79fb6028-3cee-4324-a814-089a703833a5', 1, 10, 'insurance', 'Insurance policy', 'INS-10-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-10.pdf', 'insurance-10.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(11, '62b4d3f3-4345-444a-8e58-936112b2247b', 1, 11, 'insurance', 'Insurance policy', 'INS-11-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-11.pdf', 'insurance-11.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL),
(12, '4cd600c6-745e-439e-a93d-4bd026cfbade', 1, 12, 'insurance', 'Insurance policy', 'INS-12-2026', '2026-05-24', '2027-05-24', 'Comprehensive cover', 'local', 'demo/insurance-12.pdf', 'insurance-12.pdf', 'application/pdf', 1024, NULL, '2026-07-24 00:36:59', '2026-07-24 00:36:59', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `warranty_claims`
--

CREATE TABLE `warranty_claims` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `claim_number` varchar(40) DEFAULT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `vehicle_id` bigint(20) UNSIGNED DEFAULT NULL,
  `warranty_service_id` bigint(20) UNSIGNED DEFAULT NULL,
  `work_order_id` bigint(20) UNSIGNED DEFAULT NULL,
  `claim_date` date NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `priority` varchar(20) NOT NULL DEFAULT 'normal',
  `title` varchar(200) NOT NULL,
  `issue_summary` text DEFAULT NULL,
  `diagnosis` text DEFAULT NULL,
  `resolution_notes` text DEFAULT NULL,
  `claimed_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `approved_amount` decimal(14,2) DEFAULT NULL,
  `reference_no` varchar(100) DEFAULT NULL,
  `reported_by_staff_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `submitted_at` datetime DEFAULT NULL,
  `resolved_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `warranty_claims`
--

INSERT INTO `warranty_claims` (`id`, `uuid`, `tenant_id`, `branch_id`, `claim_number`, `customer_id`, `vehicle_id`, `warranty_service_id`, `work_order_id`, `claim_date`, `status`, `priority`, `title`, `issue_summary`, `diagnosis`, `resolution_notes`, `claimed_amount`, `approved_amount`, `reference_no`, `reported_by_staff_user_id`, `submitted_at`, `resolved_at`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '473c5876-8b7b-437b-a6b0-d9f11ca404cd', 1, 1, 'WC-0001', 1, 1, 1, NULL, '2026-07-23', 'open', 'normal', 'Warranty claim demo 1', 'Seeded warranty issue 1', NULL, NULL, 2000.00, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(2, '292eb1ad-5b33-4e88-a588-8383914464c9', 1, 1, 'WC-0002', 2, 2, 2, NULL, '2026-07-22', 'approved', 'normal', 'Warranty claim demo 2', 'Seeded warranty issue 2', NULL, NULL, 4000.00, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(3, 'e8801ff8-a6d4-47ca-bd5f-a6a567580da3', 1, 1, 'WC-0003', 3, 3, 3, NULL, '2026-07-21', 'rejected', 'normal', 'Warranty claim demo 3', 'Seeded warranty issue 3', NULL, NULL, 6000.00, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(4, 'd1329cce-3b1e-4789-84bc-c0a05687f9bc', 1, 1, 'WC-0004', 4, 4, 4, NULL, '2026-07-20', 'settled', 'normal', 'Warranty claim demo 4', 'Seeded warranty issue 4', NULL, NULL, 8000.00, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(5, 'f0a63012-be25-4d7a-bd35-cb0f33441bc7', 1, 1, 'WC-0005', 5, 5, 5, NULL, '2026-07-19', 'open', 'normal', 'Warranty claim demo 5', 'Seeded warranty issue 5', NULL, NULL, 10000.00, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(6, '45a85259-c12f-40d3-af78-53f39fdc96f3', 1, 1, 'WC-0006', 6, 6, 6, NULL, '2026-07-18', 'approved', 'normal', 'Warranty claim demo 6', 'Seeded warranty issue 6', NULL, NULL, 12000.00, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(7, 'c6b7bad4-0878-4e88-8910-16dba5b436f6', 1, 1, 'WC-0007', 7, 7, 7, NULL, '2026-07-17', 'rejected', 'normal', 'Warranty claim demo 7', 'Seeded warranty issue 7', NULL, NULL, 14000.00, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(8, '09c25a37-5e01-470d-8964-6da3ed3648fb', 1, 1, 'WC-0008', 8, 8, 8, NULL, '2026-07-16', 'settled', 'normal', 'Warranty claim demo 8', 'Seeded warranty issue 8', NULL, NULL, 16000.00, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(9, '2b4742c9-b3e5-45a3-b61c-d751884eb5d5', 1, 1, 'WC-0009', 9, 9, 9, NULL, '2026-07-15', 'open', 'normal', 'Warranty claim demo 9', 'Seeded warranty issue 9', NULL, NULL, 18000.00, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(10, 'ddbb3758-b2d0-4535-b70f-8455e29f82fb', 1, 1, 'WC-0010', 10, 10, 10, NULL, '2026-07-14', 'approved', 'normal', 'Warranty claim demo 10', 'Seeded warranty issue 10', NULL, NULL, 20000.00, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `warranty_services`
--

CREATE TABLE `warranty_services` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(40) NOT NULL,
  `name` varchar(200) NOT NULL,
  `description` text DEFAULT NULL,
  `coverage_months` smallint(5) UNSIGNED DEFAULT NULL,
  `coverage_km` int(10) UNSIGNED DEFAULT NULL,
  `service_id` bigint(20) UNSIGNED DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `warranty_services`
--

INSERT INTO `warranty_services` (`id`, `uuid`, `tenant_id`, `code`, `name`, `description`, `coverage_months`, `coverage_km`, `service_id`, `is_active`, `notes`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '0189b82e-0f8a-418d-843c-1c36b365fafa', 1, 'WS-1', 'Extended warranty plan 1', 'Powertrain + electrical coverage', 13, 10000, 1, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(2, '244eb220-529a-4869-bbb3-5dcf19bd04a1', 1, 'WS-2', 'Extended warranty plan 2', 'Powertrain + electrical coverage', 14, 20000, 2, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(3, 'b76257c3-e6bb-42f7-9836-a458fc08e115', 1, 'WS-3', 'Extended warranty plan 3', 'Powertrain + electrical coverage', 15, 30000, 3, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(4, 'b4b11513-cb15-4505-81d0-54bfad99978a', 1, 'WS-4', 'Extended warranty plan 4', 'Powertrain + electrical coverage', 16, 40000, 4, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(5, 'b321349e-a1db-4ee4-ab74-694a74d84266', 1, 'WS-5', 'Extended warranty plan 5', 'Powertrain + electrical coverage', 17, 50000, 5, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(6, '9526b1e2-ef78-43ef-aff5-a6ca8fcbfbdc', 1, 'WS-6', 'Extended warranty plan 6', 'Powertrain + electrical coverage', 18, 60000, 6, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(7, 'c4d2a49f-dd56-449a-9a11-87940bc351c4', 1, 'WS-7', 'Extended warranty plan 7', 'Powertrain + electrical coverage', 19, 70000, 7, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(8, '0065aef4-4d37-4b55-81f4-690f7845c62f', 1, 'WS-8', 'Extended warranty plan 8', 'Powertrain + electrical coverage', 20, 80000, 8, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(9, '172bc6a9-21eb-42ec-a086-8c9e3012d0a0', 1, 'WS-9', 'Extended warranty plan 9', 'Powertrain + electrical coverage', 21, 90000, 9, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL),
(10, '7255751b-5302-4969-8b6d-a992484d5fad', 1, 'WS-10', 'Extended warranty plan 10', 'Powertrain + electrical coverage', 22, 100000, 10, 1, NULL, '2026-07-24 00:37:05', '2026-07-24 00:37:05', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `work_orders`
--

CREATE TABLE `work_orders` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `branch_id` bigint(20) UNSIGNED NOT NULL,
  `wo_number` varchar(40) NOT NULL,
  `appointment_id` bigint(20) UNSIGNED DEFAULT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `vehicle_id` bigint(20) UNSIGNED NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'draft',
  `priority` varchar(20) NOT NULL DEFAULT 'normal',
  `advisor_staff_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `complaint` text DEFAULT NULL,
  `advisor_notes` text DEFAULT NULL,
  `customer_notes` text DEFAULT NULL,
  `inspection_notes` text DEFAULT NULL,
  `inspection_completed_at` datetime DEFAULT NULL,
  `service_started_at` datetime DEFAULT NULL,
  `odometer_in` decimal(12,1) DEFAULT NULL,
  `promised_at` datetime DEFAULT NULL,
  `checked_in_at` datetime DEFAULT NULL,
  `ready_at` datetime DEFAULT NULL,
  `delivered_at` datetime DEFAULT NULL,
  `closed_at` datetime DEFAULT NULL,
  `qc_passed_at` datetime DEFAULT NULL,
  `qc_by_staff_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `qa_notes` text DEFAULT NULL,
  `payment_status` varchar(30) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `work_orders`
--

INSERT INTO `work_orders` (`id`, `uuid`, `tenant_id`, `branch_id`, `wo_number`, `appointment_id`, `customer_id`, `vehicle_id`, `status`, `priority`, `advisor_staff_user_id`, `complaint`, `advisor_notes`, `customer_notes`, `inspection_notes`, `inspection_completed_at`, `service_started_at`, `odometer_in`, `promised_at`, `checked_in_at`, `ready_at`, `delivered_at`, `closed_at`, `qc_passed_at`, `qc_by_staff_user_id`, `qa_notes`, `payment_status`, `created_at`, `updated_at`, `deleted_at`) VALUES
(1, '76ca37f2-93db-4fc5-a60a-e573ab8b9a25', 1, 1, 'WO-000001', 1, 1, 1, 'inspection', 'normal', NULL, 'Brake noise', NULL, NULL, NULL, NULL, NULL, 11200.0, '2026-07-26 06:07:03', '2026-07-20 06:07:03', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(2, '6d34aef8-a833-48c8-9c8a-c48bdcdb5035', 1, 1, 'WO-000002', 2, 2, 2, 'in_progress', 'normal', NULL, 'Oil change', NULL, NULL, NULL, NULL, NULL, 12400.0, '2026-07-26 06:07:03', '2026-07-21 06:07:03', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(3, 'bf8f23ea-def4-4517-a6a7-102f9445f492', 1, 1, 'WO-000003', 3, 3, 3, 'estimate_pending', 'normal', NULL, 'AC not cooling', NULL, NULL, NULL, NULL, NULL, 13600.0, '2026-07-26 06:07:03', '2026-07-22 06:07:03', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(4, '87b76130-0496-4b80-a9c6-32ba6e0d2e7b', 1, 1, 'WO-000004', 4, 4, 4, 'ready', 'normal', NULL, 'Battery weak', NULL, NULL, NULL, NULL, NULL, 14800.0, '2026-07-26 06:07:03', '2026-07-23 06:07:03', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(5, 'fee07892-d3ec-4d9d-9f0a-c512bf9dd2ff', 1, 1, 'WO-000005', 5, 5, 5, 'qc', 'high', NULL, 'Vibration', NULL, NULL, NULL, NULL, NULL, 16000.0, '2026-07-26 06:07:03', '2026-07-24 06:07:03', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(6, '4f4b60e5-bff7-4b76-b93e-76bcb8f44dd8', 1, 1, 'WO-000006', 6, 6, 6, 'approved', 'normal', NULL, 'Brake noise', NULL, NULL, NULL, NULL, NULL, 17200.0, '2026-07-26 06:07:03', '2026-07-24 06:07:03', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:03', '2026-07-24 00:37:03', NULL),
(7, 'd36c733f-f4ad-44d8-9a33-0ff123da94f4', 1, 1, 'WO-000007', 7, 7, 7, 'parts_pending', 'normal', NULL, 'Oil change', NULL, NULL, NULL, NULL, NULL, 18400.0, '2026-07-26 06:07:04', '2026-07-24 06:07:04', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(8, 'eb8a8a8a-85ba-44d8-8d7e-79fd1aae305a', 1, 1, 'WO-000008', 8, 8, 8, 'delivered', 'normal', NULL, 'AC not cooling', NULL, NULL, NULL, NULL, NULL, 19600.0, '2026-07-26 06:07:04', '2026-07-24 06:07:04', NULL, NULL, NULL, NULL, NULL, NULL, 'paid', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(9, '132ef96c-df03-4937-b8ef-0597fed2027c', 1, 1, 'WO-000009', 9, 9, 9, 'checked_in', 'normal', NULL, 'Battery weak', NULL, NULL, NULL, NULL, NULL, 20800.0, '2026-07-26 06:07:04', '2026-07-24 06:07:04', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(10, '3bd64375-978a-485c-8fd5-480e05771fa2', 1, 1, 'WO-000010', 10, 10, 10, 'awaiting_approval', 'high', NULL, 'Vibration', NULL, NULL, NULL, NULL, NULL, 22000.0, '2026-07-26 06:07:04', '2026-07-24 06:07:04', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(11, '2a965b87-2cdb-4b83-9f68-69f823793f4b', 1, 1, 'WO-000011', 11, 11, 11, 'in_progress', 'normal', NULL, 'Brake noise', NULL, NULL, NULL, NULL, NULL, 23200.0, '2026-07-26 06:07:04', '2026-07-24 06:07:04', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL),
(12, 'c0e742a8-f2c9-4e6c-8d7a-e62c82fc4f14', 1, 1, 'WO-000012', 12, 12, 12, 'closed', 'normal', NULL, 'Oil change', NULL, NULL, NULL, NULL, NULL, 24400.0, '2026-07-26 06:07:04', '2026-07-24 06:07:04', NULL, NULL, NULL, NULL, NULL, NULL, 'paid', '2026-07-24 00:37:04', '2026-07-24 00:37:04', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `work_order_inspections`
--

CREATE TABLE `work_order_inspections` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `work_order_id` bigint(20) UNSIGNED NOT NULL,
  `item_code` varchar(60) DEFAULT NULL,
  `label` varchar(255) NOT NULL,
  `result` varchar(30) NOT NULL DEFAULT 'ok',
  `notes` text DEFAULT NULL,
  `inspected_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `work_order_lines`
--

CREATE TABLE `work_order_lines` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `uuid` char(36) NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `work_order_id` bigint(20) UNSIGNED NOT NULL,
  `line_type` varchar(20) NOT NULL,
  `service_id` bigint(20) UNSIGNED DEFAULT NULL,
  `part_id` bigint(20) UNSIGNED DEFAULT NULL,
  `description` varchar(255) NOT NULL,
  `qty` decimal(14,3) NOT NULL DEFAULT 1.000,
  `unit_price` decimal(14,2) NOT NULL DEFAULT 0.00,
  `unit_cost` decimal(14,4) DEFAULT NULL,
  `tax_rate_id` bigint(20) UNSIGNED DEFAULT NULL,
  `tax_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `line_total` decimal(14,2) NOT NULL DEFAULT 0.00,
  `is_billable` tinyint(1) NOT NULL DEFAULT 1,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `work_order_lines`
--

INSERT INTO `work_order_lines` (`id`, `uuid`, `tenant_id`, `work_order_id`, `line_type`, `service_id`, `part_id`, `description`, `qty`, `unit_price`, `unit_cost`, `tax_rate_id`, `tax_amount`, `line_total`, `is_billable`, `sort_order`, `created_at`, `updated_at`) VALUES
(1, '60e53ced-9a3e-4456-a631-c389cfcd9658', 1, 1, 'labor', NULL, NULL, 'Engine Oil Change', 1.000, 1499.00, NULL, NULL, 0.00, 1499.00, 1, 1, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(2, '4bff0858-32bb-499b-bb66-69058174d32c', 1, 1, 'part', NULL, NULL, 'Consumables / parts', 1.000, 550.00, NULL, NULL, 0.00, 550.00, 1, 2, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(3, 'f852db91-1f19-4b5c-80b5-f167fd753823', 1, 2, 'labor', NULL, NULL, 'General Inspection', 1.000, 799.00, NULL, NULL, 0.00, 799.00, 1, 1, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(4, '80a005ef-91ef-43aa-8a97-fc2ebbed7cd8', 1, 2, 'part', NULL, NULL, 'Consumables / parts', 1.000, 600.00, NULL, NULL, 0.00, 600.00, 1, 2, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(5, 'f5653949-f9f2-4798-9202-e80c93104c22', 1, 3, 'labor', NULL, NULL, 'Brake Pad Replacement', 1.000, 3499.00, NULL, NULL, 0.00, 3499.00, 1, 1, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(6, '051557ab-2286-4caf-b7dc-d24909b3281b', 1, 3, 'part', NULL, NULL, 'Consumables / parts', 1.000, 650.00, NULL, NULL, 0.00, 650.00, 1, 2, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(7, 'c8bcf289-063b-47f4-8cd0-7c6f3bb89a8c', 1, 4, 'labor', NULL, NULL, 'AC Gas Top-up', 1.000, 2499.00, NULL, NULL, 0.00, 2499.00, 1, 1, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(8, '035478fa-49db-45c6-8612-832dc635312d', 1, 4, 'part', NULL, NULL, 'Consumables / parts', 1.000, 700.00, NULL, NULL, 0.00, 700.00, 1, 2, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(9, 'b5868715-f28f-45a7-9e9c-d5892a74c1cf', 1, 5, 'labor', NULL, NULL, 'Wheel Alignment', 1.000, 999.00, NULL, NULL, 0.00, 999.00, 1, 1, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(10, '39261d6e-d9d4-444a-96d3-e7a5f3f910d6', 1, 5, 'part', NULL, NULL, 'Consumables / parts', 1.000, 750.00, NULL, NULL, 0.00, 750.00, 1, 2, '2026-07-24 00:37:03', '2026-07-24 00:37:03'),
(11, 'af317076-1636-4a15-8b95-10afcdb0ec77', 1, 6, 'labor', NULL, NULL, 'Battery Replacement', 1.000, 1999.00, NULL, NULL, 0.00, 1999.00, 1, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(12, '85373f47-f8bd-4f67-ac64-ebd3daafc6bb', 1, 6, 'part', NULL, NULL, 'Consumables / parts', 1.000, 800.00, NULL, NULL, 0.00, 800.00, 1, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(13, 'c0edff9c-1ec1-4c17-a2c9-74e128ce48f9', 1, 7, 'labor', NULL, NULL, 'Spark Plug Replacement', 1.000, 1299.00, NULL, NULL, 0.00, 1299.00, 1, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(14, 'f554c612-44f8-402b-b13f-7af465a0cc62', 1, 7, 'part', NULL, NULL, 'Consumables / parts', 1.000, 850.00, NULL, NULL, 0.00, 850.00, 1, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(15, '1853abc3-deec-4808-b2b2-74db62e6b4dc', 1, 8, 'labor', NULL, NULL, 'Air Filter Replacement', 1.000, 699.00, NULL, NULL, 0.00, 699.00, 1, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(16, '917c678c-a4d2-477b-9ab9-67fbdda13108', 1, 8, 'part', NULL, NULL, 'Consumables / parts', 1.000, 900.00, NULL, NULL, 0.00, 900.00, 1, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(17, '9310eae8-84bf-4ff8-8ebb-5b1bb9b17966', 1, 9, 'labor', NULL, NULL, 'Full Car Detailing', 1.000, 3999.00, NULL, NULL, 0.00, 3999.00, 1, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(18, 'fcbb97f1-0e02-4b21-87aa-a029670a54b0', 1, 9, 'part', NULL, NULL, 'Consumables / parts', 1.000, 950.00, NULL, NULL, 0.00, 950.00, 1, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(19, '5c56efa1-302d-4e11-8ce9-389db5c9c1dd', 1, 10, 'labor', NULL, NULL, 'OBD Diagnostics', 1.000, 899.00, NULL, NULL, 0.00, 899.00, 1, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(20, '5086082d-cf33-4bf3-995e-e354d13af2e0', 1, 10, 'part', NULL, NULL, 'Consumables / parts', 1.000, 1000.00, NULL, NULL, 0.00, 1000.00, 1, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(21, '12745d0e-9ad6-4304-aae8-1b134fd11189', 1, 11, 'labor', NULL, NULL, 'Coolant Flush', 1.000, 1599.00, NULL, NULL, 0.00, 1599.00, 1, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(22, '00e35be6-a3b7-43e7-a2d8-4f022bc515e6', 1, 11, 'part', NULL, NULL, 'Consumables / parts', 1.000, 1050.00, NULL, NULL, 0.00, 1050.00, 1, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(23, 'eba2297f-4ba2-44d6-b278-03d9b12f28ab', 1, 12, 'labor', NULL, NULL, 'Clutch Overhaul', 1.000, 8999.00, NULL, NULL, 0.00, 8999.00, 1, 1, '2026-07-24 00:37:04', '2026-07-24 00:37:04'),
(24, '38de9cc6-f650-46c4-8a1e-27af66e0ecf7', 1, 12, 'part', NULL, NULL, 'Consumables / parts', 1.000, 1100.00, NULL, NULL, 0.00, 1100.00, 1, 2, '2026-07-24 00:37:04', '2026-07-24 00:37:04');

-- --------------------------------------------------------

--
-- Table structure for table `work_order_status_history`
--

CREATE TABLE `work_order_status_history` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tenant_id` bigint(20) UNSIGNED NOT NULL,
  `work_order_id` bigint(20) UNSIGNED NOT NULL,
  `from_status` varchar(30) DEFAULT NULL,
  `to_status` varchar(30) NOT NULL,
  `changed_by_type` varchar(30) NOT NULL DEFAULT 'staff_user',
  `changed_by_id` bigint(20) UNSIGNED DEFAULT NULL,
  `note` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `work_order_status_history`
--

INSERT INTO `work_order_status_history` (`id`, `tenant_id`, `work_order_id`, `from_status`, `to_status`, `changed_by_type`, `changed_by_id`, `note`, `created_at`) VALUES
(1, 1, 1, 'checked_in', 'inspection', 'staff_user', 1, 'Seeded status', '2026-07-23 23:37:03'),
(2, 1, 2, 'checked_in', 'in_progress', 'staff_user', 1, 'Seeded status', '2026-07-23 22:37:03'),
(3, 1, 3, 'checked_in', 'estimate_pending', 'staff_user', 1, 'Seeded status', '2026-07-23 21:37:03'),
(4, 1, 4, 'checked_in', 'ready', 'staff_user', 1, 'Seeded status', '2026-07-23 20:37:03'),
(5, 1, 5, 'checked_in', 'qc', 'staff_user', 1, 'Seeded status', '2026-07-23 19:37:03'),
(6, 1, 6, 'checked_in', 'approved', 'staff_user', 1, 'Seeded status', '2026-07-23 18:37:04'),
(7, 1, 7, 'checked_in', 'parts_pending', 'staff_user', 1, 'Seeded status', '2026-07-23 17:37:04'),
(8, 1, 8, 'checked_in', 'delivered', 'staff_user', 1, 'Seeded status', '2026-07-23 16:37:04'),
(9, 1, 9, 'checked_in', 'checked_in', 'staff_user', 1, 'Seeded status', '2026-07-23 15:37:04'),
(10, 1, 10, 'checked_in', 'awaiting_approval', 'staff_user', 1, 'Seeded status', '2026-07-23 14:37:04'),
(11, 1, 11, 'checked_in', 'in_progress', 'staff_user', 1, 'Seeded status', '2026-07-23 13:37:04'),
(12, 1, 12, 'checked_in', 'closed', 'staff_user', 1, 'Seeded status', '2026-07-23 12:37:04');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `appointments`
--
ALTER TABLE `appointments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `appointments_uuid_unique` (`uuid`),
  ADD KEY `appointments_branch_id_foreign` (`branch_id`),
  ADD KEY `appointments_customer_id_foreign` (`customer_id`),
  ADD KEY `appointments_vehicle_id_foreign` (`vehicle_id`),
  ADD KEY `appointments_service_id_foreign` (`service_id`),
  ADD KEY `appointments_service_package_id_foreign` (`service_package_id`),
  ADD KEY `appointments_tenant_id_branch_id_scheduled_start_index` (`tenant_id`,`branch_id`,`scheduled_start`),
  ADD KEY `appointments_tenant_id_status_index` (`tenant_id`,`status`),
  ADD KEY `appointments_work_order_id_index` (`work_order_id`);

--
-- Indexes for table `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `audit_logs_tenant_id_created_at_index` (`tenant_id`,`created_at`),
  ADD KEY `audit_logs_tenant_id_entity_type_entity_id_index` (`tenant_id`,`entity_type`,`entity_id`);

--
-- Indexes for table `bays`
--
ALTER TABLE `bays`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `bays_tenant_id_branch_id_code_unique` (`tenant_id`,`branch_id`,`code`),
  ADD UNIQUE KEY `bays_uuid_unique` (`uuid`),
  ADD KEY `bays_branch_id_foreign` (`branch_id`),
  ADD KEY `bays_tenant_id_branch_id_is_active_index` (`tenant_id`,`branch_id`,`is_active`);

--
-- Indexes for table `branches`
--
ALTER TABLE `branches`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `branches_tenant_id_code_unique` (`tenant_id`,`code`),
  ADD UNIQUE KEY `branches_uuid_unique` (`uuid`);

--
-- Indexes for table `branch_holidays`
--
ALTER TABLE `branch_holidays`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `branch_holidays_branch_id_holiday_date_unique` (`branch_id`,`holiday_date`),
  ADD UNIQUE KEY `branch_holidays_uuid_unique` (`uuid`),
  ADD KEY `branch_holidays_tenant_id_branch_id_holiday_date_index` (`tenant_id`,`branch_id`,`holiday_date`);

--
-- Indexes for table `branch_staff_user`
--
ALTER TABLE `branch_staff_user`
  ADD PRIMARY KEY (`branch_id`,`staff_user_id`),
  ADD KEY `branch_staff_user_staff_user_id_foreign` (`staff_user_id`);

--
-- Indexes for table `branch_working_hours`
--
ALTER TABLE `branch_working_hours`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `branch_working_hours_branch_id_weekday_unique` (`branch_id`,`weekday`),
  ADD KEY `branch_working_hours_tenant_id_branch_id_index` (`tenant_id`,`branch_id`);

--
-- Indexes for table `cache`
--
ALTER TABLE `cache`
  ADD PRIMARY KEY (`key`);

--
-- Indexes for table `cache_locks`
--
ALTER TABLE `cache_locks`
  ADD PRIMARY KEY (`key`);

--
-- Indexes for table `customers`
--
ALTER TABLE `customers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `customers_uuid_unique` (`uuid`),
  ADD KEY `customers_tenant_id_phone_index` (`tenant_id`,`phone`),
  ADD KEY `customers_tenant_id_email_index` (`tenant_id`,`email`),
  ADD KEY `customers_tenant_id_display_name_index` (`tenant_id`,`display_name`);

--
-- Indexes for table `customer_groups`
--
ALTER TABLE `customer_groups`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `customer_groups_tenant_id_code_unique` (`tenant_id`,`code`),
  ADD UNIQUE KEY `customer_groups_uuid_unique` (`uuid`),
  ADD KEY `customer_groups_tenant_id_is_active_index` (`tenant_id`,`is_active`);

--
-- Indexes for table `customer_group_customer`
--
ALTER TABLE `customer_group_customer`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `customer_group_customer_customer_group_id_customer_id_unique` (`customer_group_id`,`customer_id`),
  ADD KEY `customer_group_customer_customer_id_foreign` (`customer_id`),
  ADD KEY `customer_group_customer_tenant_id_customer_id_index` (`tenant_id`,`customer_id`);

--
-- Indexes for table `customer_users`
--
ALTER TABLE `customer_users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `customer_users_tenant_id_email_unique` (`tenant_id`,`email`),
  ADD UNIQUE KEY `customer_users_uuid_unique` (`uuid`),
  ADD KEY `customer_users_customer_id_index` (`customer_id`),
  ADD KEY `customer_users_fleet_account_id_index` (`fleet_account_id`);

--
-- Indexes for table `device_registrations`
--
ALTER TABLE `device_registrations`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `device_registrations_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `device_tenant_push_unique` (`tenant_id`,`push_token`),
  ADD KEY `device_owner_idx` (`tenant_id`,`owner_type`,`owner_id`);

--
-- Indexes for table `estimates`
--
ALTER TABLE `estimates`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `estimates_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `estimates_tenant_id_branch_id_estimate_number_unique` (`tenant_id`,`branch_id`,`estimate_number`),
  ADD KEY `estimates_branch_id_foreign` (`branch_id`),
  ADD KEY `estimates_customer_id_foreign` (`customer_id`),
  ADD KEY `estimates_vehicle_id_foreign` (`vehicle_id`),
  ADD KEY `estimates_work_order_id_foreign` (`work_order_id`),
  ADD KEY `estimates_created_by_staff_user_id_foreign` (`created_by_staff_user_id`),
  ADD KEY `estimates_tenant_id_status_index` (`tenant_id`,`status`),
  ADD KEY `estimates_tenant_id_customer_id_index` (`tenant_id`,`customer_id`),
  ADD KEY `estimates_tenant_id_estimate_date_index` (`tenant_id`,`estimate_date`);

--
-- Indexes for table `estimate_lines`
--
ALTER TABLE `estimate_lines`
  ADD PRIMARY KEY (`id`),
  ADD KEY `estimate_lines_tenant_id_foreign` (`tenant_id`),
  ADD KEY `estimate_lines_estimate_id_foreign` (`estimate_id`),
  ADD KEY `estimate_lines_work_order_line_id_foreign` (`work_order_line_id`),
  ADD KEY `estimate_lines_tax_rate_id_foreign` (`tax_rate_id`);

--
-- Indexes for table `expenses`
--
ALTER TABLE `expenses`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `expenses_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `expenses_tenant_id_branch_id_expense_number_unique` (`tenant_id`,`branch_id`,`expense_number`),
  ADD KEY `expenses_branch_id_foreign` (`branch_id`),
  ADD KEY `expenses_recorded_by_staff_user_id_foreign` (`recorded_by_staff_user_id`),
  ADD KEY `expenses_tenant_id_status_index` (`tenant_id`,`status`),
  ADD KEY `expenses_tenant_id_category_index` (`tenant_id`,`category`),
  ADD KEY `expenses_tenant_id_expense_date_index` (`tenant_id`,`expense_date`);

--
-- Indexes for table `failed_jobs`
--
ALTER TABLE `failed_jobs`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `failed_jobs_uuid_unique` (`uuid`);

--
-- Indexes for table `feature_flags`
--
ALTER TABLE `feature_flags`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `feature_flags_tenant_id_feature_key_unique` (`tenant_id`,`feature_key`);

--
-- Indexes for table `fleet_accounts`
--
ALTER TABLE `fleet_accounts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `fleet_accounts_tenant_id_account_code_unique` (`tenant_id`,`account_code`),
  ADD UNIQUE KEY `fleet_accounts_tenant_id_customer_id_unique` (`tenant_id`,`customer_id`),
  ADD UNIQUE KEY `fleet_accounts_uuid_unique` (`uuid`),
  ADD KEY `fleet_accounts_customer_id_foreign` (`customer_id`),
  ADD KEY `fleet_accounts_tenant_id_status_index` (`tenant_id`,`status`);

--
-- Indexes for table `fleet_contracts`
--
ALTER TABLE `fleet_contracts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `fleet_contracts_tenant_id_contract_number_unique` (`tenant_id`,`contract_number`),
  ADD UNIQUE KEY `fleet_contracts_uuid_unique` (`uuid`),
  ADD KEY `fleet_contracts_fleet_account_id_foreign` (`fleet_account_id`),
  ADD KEY `fleet_contracts_tenant_id_status_index` (`tenant_id`,`status`),
  ADD KEY `fleet_contracts_tenant_id_fleet_account_id_index` (`tenant_id`,`fleet_account_id`),
  ADD KEY `fleet_contracts_tenant_id_end_date_index` (`tenant_id`,`end_date`);

--
-- Indexes for table `inspection_templates`
--
ALTER TABLE `inspection_templates`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `inspection_templates_tenant_id_name_unique` (`tenant_id`,`name`),
  ADD UNIQUE KEY `inspection_templates_uuid_unique` (`uuid`),
  ADD KEY `inspection_templates_tenant_id_is_active_index` (`tenant_id`,`is_active`);

--
-- Indexes for table `invoices`
--
ALTER TABLE `invoices`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `invoices_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `invoices_tenant_id_branch_id_invoice_number_unique` (`tenant_id`,`branch_id`,`invoice_number`),
  ADD KEY `invoices_branch_id_foreign` (`branch_id`),
  ADD KEY `invoices_work_order_id_foreign` (`work_order_id`),
  ADD KEY `invoices_customer_id_foreign` (`customer_id`),
  ADD KEY `invoices_tenant_id_work_order_id_index` (`tenant_id`,`work_order_id`);

--
-- Indexes for table `invoice_lines`
--
ALTER TABLE `invoice_lines`
  ADD PRIMARY KEY (`id`),
  ADD KEY `invoice_lines_tenant_id_foreign` (`tenant_id`),
  ADD KEY `invoice_lines_invoice_id_foreign` (`invoice_id`),
  ADD KEY `invoice_lines_work_order_line_id_foreign` (`work_order_line_id`),
  ADD KEY `invoice_lines_tax_rate_id_foreign` (`tax_rate_id`);

--
-- Indexes for table `jobs`
--
ALTER TABLE `jobs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `jobs_queue_index` (`queue`);

--
-- Indexes for table `job_batches`
--
ALTER TABLE `job_batches`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `loyalty_members`
--
ALTER TABLE `loyalty_members`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `loyalty_members_tenant_id_customer_id_unique` (`tenant_id`,`customer_id`),
  ADD UNIQUE KEY `loyalty_members_tenant_id_member_code_unique` (`tenant_id`,`member_code`),
  ADD UNIQUE KEY `loyalty_members_uuid_unique` (`uuid`),
  ADD KEY `loyalty_members_customer_id_foreign` (`customer_id`),
  ADD KEY `loyalty_members_loyalty_tier_id_foreign` (`loyalty_tier_id`),
  ADD KEY `loyalty_members_tenant_id_status_index` (`tenant_id`,`status`);

--
-- Indexes for table `loyalty_point_entries`
--
ALTER TABLE `loyalty_point_entries`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `loyalty_point_entries_uuid_unique` (`uuid`),
  ADD KEY `loyalty_point_entries_loyalty_member_id_foreign` (`loyalty_member_id`),
  ADD KEY `loyalty_point_entries_tenant_id_loyalty_member_id_index` (`tenant_id`,`loyalty_member_id`);

--
-- Indexes for table `loyalty_programs`
--
ALTER TABLE `loyalty_programs`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `loyalty_programs_tenant_id_unique` (`tenant_id`),
  ADD UNIQUE KEY `loyalty_programs_uuid_unique` (`uuid`);

--
-- Indexes for table `loyalty_tiers`
--
ALTER TABLE `loyalty_tiers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `loyalty_tiers_tenant_id_code_unique` (`tenant_id`,`code`),
  ADD UNIQUE KEY `loyalty_tiers_uuid_unique` (`uuid`),
  ADD KEY `loyalty_tiers_tenant_id_min_points_index` (`tenant_id`,`min_points`);

--
-- Indexes for table `marketing_coupons`
--
ALTER TABLE `marketing_coupons`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `marketing_coupons_tenant_id_code_unique` (`tenant_id`,`code`),
  ADD UNIQUE KEY `marketing_coupons_uuid_unique` (`uuid`),
  ADD KEY `marketing_coupons_tenant_id_is_active_index` (`tenant_id`,`is_active`),
  ADD KEY `marketing_coupons_tenant_id_discount_type_index` (`tenant_id`,`discount_type`);

--
-- Indexes for table `marketing_promotions`
--
ALTER TABLE `marketing_promotions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `marketing_promotions_tenant_id_code_unique` (`tenant_id`,`code`),
  ADD UNIQUE KEY `marketing_promotions_uuid_unique` (`uuid`),
  ADD KEY `marketing_promotions_tenant_id_is_active_index` (`tenant_id`,`is_active`),
  ADD KEY `marketing_promotions_tenant_id_promo_type_index` (`tenant_id`,`promo_type`),
  ADD KEY `marketing_promotions_tenant_id_channel_index` (`tenant_id`,`channel`);

--
-- Indexes for table `migrations`
--
ALTER TABLE `migrations`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `number_series`
--
ALTER TABLE `number_series`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `number_series_tenant_id_branch_id_series_type_unique` (`tenant_id`,`branch_id`,`series_type`),
  ADD KEY `number_series_branch_id_foreign` (`branch_id`);

--
-- Indexes for table `parts`
--
ALTER TABLE `parts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `parts_tenant_id_sku_unique` (`tenant_id`,`sku`),
  ADD UNIQUE KEY `parts_uuid_unique` (`uuid`),
  ADD KEY `parts_tax_rate_id_foreign` (`tax_rate_id`),
  ADD KEY `parts_tenant_id_name_index` (`tenant_id`,`name`);

--
-- Indexes for table `password_reset_tokens`
--
ALTER TABLE `password_reset_tokens`
  ADD PRIMARY KEY (`email`);

--
-- Indexes for table `payments`
--
ALTER TABLE `payments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `payments_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `payments_tenant_id_idempotency_key_unique` (`tenant_id`,`idempotency_key`),
  ADD KEY `payments_branch_id_foreign` (`branch_id`),
  ADD KEY `payments_customer_id_foreign` (`customer_id`),
  ADD KEY `payments_tenant_id_customer_id_paid_at_index` (`tenant_id`,`customer_id`,`paid_at`);

--
-- Indexes for table `payment_allocations`
--
ALTER TABLE `payment_allocations`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `payment_allocations_payment_id_invoice_id_unique` (`payment_id`,`invoice_id`),
  ADD KEY `payment_allocations_tenant_id_foreign` (`tenant_id`),
  ADD KEY `payment_allocations_invoice_id_foreign` (`invoice_id`);

--
-- Indexes for table `permissions`
--
ALTER TABLE `permissions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `permissions_code_unique` (`code`);

--
-- Indexes for table `personal_access_tokens`
--
ALTER TABLE `personal_access_tokens`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `personal_access_tokens_token_unique` (`token`),
  ADD KEY `personal_access_tokens_tokenable_type_tokenable_id_index` (`tokenable_type`,`tokenable_id`),
  ADD KEY `personal_access_tokens_expires_at_index` (`expires_at`);

--
-- Indexes for table `plans`
--
ALTER TABLE `plans`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `plans_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `plans_code_unique` (`code`);

--
-- Indexes for table `plan_entitlements`
--
ALTER TABLE `plan_entitlements`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `plan_entitlements_plan_id_feature_key_unique` (`plan_id`,`feature_key`);

--
-- Indexes for table `platform_backup_runs`
--
ALTER TABLE `platform_backup_runs`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `platform_backup_runs_uuid_unique` (`uuid`),
  ADD KEY `platform_backup_runs_created_by_foreign` (`created_by`),
  ADD KEY `platform_backup_runs_status_created_at_index` (`status`,`created_at`);

--
-- Indexes for table `platform_email_providers`
--
ALTER TABLE `platform_email_providers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `platform_email_providers_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `platform_email_providers_code_unique` (`code`),
  ADD KEY `platform_email_providers_is_active_is_default_index` (`is_active`,`is_default`),
  ADD KEY `platform_email_providers_driver_index` (`driver`);

--
-- Indexes for table `platform_payment_gateways`
--
ALTER TABLE `platform_payment_gateways`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `platform_payment_gateways_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `platform_payment_gateways_code_unique` (`code`),
  ADD KEY `platform_payment_gateways_is_active_is_default_index` (`is_active`,`is_default`),
  ADD KEY `platform_payment_gateways_driver_index` (`driver`),
  ADD KEY `platform_payment_gateways_mode_index` (`mode`);

--
-- Indexes for table `platform_settings`
--
ALTER TABLE `platform_settings`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `platform_settings_key_unique` (`key`);

--
-- Indexes for table `platform_sms_providers`
--
ALTER TABLE `platform_sms_providers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `platform_sms_providers_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `platform_sms_providers_code_unique` (`code`),
  ADD KEY `platform_sms_providers_is_active_is_default_index` (`is_active`,`is_default`),
  ADD KEY `platform_sms_providers_driver_index` (`driver`);

--
-- Indexes for table `platform_users`
--
ALTER TABLE `platform_users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `platform_users_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `platform_users_email_unique` (`email`);

--
-- Indexes for table `platform_whatsapp_providers`
--
ALTER TABLE `platform_whatsapp_providers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `platform_whatsapp_providers_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `platform_whatsapp_providers_code_unique` (`code`),
  ADD KEY `platform_whatsapp_providers_is_active_is_default_index` (`is_active`,`is_default`),
  ADD KEY `platform_whatsapp_providers_driver_index` (`driver`);

--
-- Indexes for table `purchase_orders`
--
ALTER TABLE `purchase_orders`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `purchase_orders_tenant_id_branch_id_po_number_unique` (`tenant_id`,`branch_id`,`po_number`),
  ADD UNIQUE KEY `purchase_orders_uuid_unique` (`uuid`),
  ADD KEY `purchase_orders_branch_id_foreign` (`branch_id`),
  ADD KEY `purchase_orders_supplier_id_foreign` (`supplier_id`),
  ADD KEY `purchase_orders_tenant_id_status_index` (`tenant_id`,`status`),
  ADD KEY `purchase_orders_tenant_id_order_date_index` (`tenant_id`,`order_date`);

--
-- Indexes for table `purchase_order_lines`
--
ALTER TABLE `purchase_order_lines`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `purchase_order_lines_uuid_unique` (`uuid`),
  ADD KEY `purchase_order_lines_purchase_order_id_foreign` (`purchase_order_id`),
  ADD KEY `purchase_order_lines_part_id_foreign` (`part_id`),
  ADD KEY `purchase_order_lines_tenant_id_purchase_order_id_index` (`tenant_id`,`purchase_order_id`);

--
-- Indexes for table `purchase_returns`
--
ALTER TABLE `purchase_returns`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `purchase_returns_tenant_id_branch_id_return_number_unique` (`tenant_id`,`branch_id`,`return_number`),
  ADD UNIQUE KEY `purchase_returns_uuid_unique` (`uuid`),
  ADD KEY `purchase_returns_branch_id_foreign` (`branch_id`),
  ADD KEY `purchase_returns_supplier_id_foreign` (`supplier_id`),
  ADD KEY `purchase_returns_purchase_order_id_foreign` (`purchase_order_id`),
  ADD KEY `purchase_returns_tenant_id_status_index` (`tenant_id`,`status`),
  ADD KEY `purchase_returns_tenant_id_return_date_index` (`tenant_id`,`return_date`);

--
-- Indexes for table `purchase_return_lines`
--
ALTER TABLE `purchase_return_lines`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `purchase_return_lines_uuid_unique` (`uuid`),
  ADD KEY `purchase_return_lines_purchase_return_id_foreign` (`purchase_return_id`),
  ADD KEY `purchase_return_lines_part_id_foreign` (`part_id`),
  ADD KEY `purchase_return_lines_tenant_id_purchase_return_id_index` (`tenant_id`,`purchase_return_id`);

--
-- Indexes for table `roles`
--
ALTER TABLE `roles`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `roles_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `roles_tenant_key_code_unique` (`tenant_key`,`code`),
  ADD KEY `roles_tenant_id_foreign` (`tenant_id`),
  ADD KEY `roles_realm_code_index` (`realm`,`code`);

--
-- Indexes for table `role_permission`
--
ALTER TABLE `role_permission`
  ADD PRIMARY KEY (`role_id`,`permission_id`),
  ADD KEY `role_permission_permission_id_foreign` (`permission_id`);

--
-- Indexes for table `services`
--
ALTER TABLE `services`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `services_tenant_id_code_unique` (`tenant_id`,`code`),
  ADD UNIQUE KEY `services_uuid_unique` (`uuid`),
  ADD KEY `services_tax_rate_id_foreign` (`tax_rate_id`),
  ADD KEY `services_service_category_id_foreign` (`service_category_id`);

--
-- Indexes for table `service_categories`
--
ALTER TABLE `service_categories`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `service_categories_tenant_id_code_unique` (`tenant_id`,`code`),
  ADD UNIQUE KEY `service_categories_uuid_unique` (`uuid`);

--
-- Indexes for table `service_packages`
--
ALTER TABLE `service_packages`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `service_packages_tenant_id_code_unique` (`tenant_id`,`code`),
  ADD UNIQUE KEY `service_packages_uuid_unique` (`uuid`);

--
-- Indexes for table `service_package_items`
--
ALTER TABLE `service_package_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `service_package_items_tenant_id_foreign` (`tenant_id`),
  ADD KEY `service_package_items_service_package_id_foreign` (`service_package_id`),
  ADD KEY `service_package_items_service_id_foreign` (`service_id`);

--
-- Indexes for table `sessions`
--
ALTER TABLE `sessions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `sessions_user_id_index` (`user_id`),
  ADD KEY `sessions_last_activity_index` (`last_activity`);

--
-- Indexes for table `staff_attendance`
--
ALTER TABLE `staff_attendance`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `staff_attendance_unique_day` (`tenant_id`,`staff_user_id`,`attendance_date`),
  ADD UNIQUE KEY `staff_attendance_uuid_unique` (`uuid`),
  ADD KEY `staff_attendance_branch_id_foreign` (`branch_id`),
  ADD KEY `staff_attendance_staff_user_id_foreign` (`staff_user_id`),
  ADD KEY `staff_attendance_recorded_by_staff_user_id_foreign` (`recorded_by_staff_user_id`),
  ADD KEY `staff_attendance_tenant_id_branch_id_attendance_date_index` (`tenant_id`,`branch_id`,`attendance_date`),
  ADD KEY `staff_attendance_tenant_id_status_index` (`tenant_id`,`status`);

--
-- Indexes for table `staff_invites`
--
ALTER TABLE `staff_invites`
  ADD PRIMARY KEY (`id`),
  ADD KEY `staff_invites_role_id_foreign` (`role_id`),
  ADD KEY `staff_invites_tenant_id_email_index` (`tenant_id`,`email`);

--
-- Indexes for table `staff_shifts`
--
ALTER TABLE `staff_shifts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `staff_shifts_uuid_unique` (`uuid`),
  ADD KEY `staff_shifts_branch_id_foreign` (`branch_id`),
  ADD KEY `staff_shifts_staff_user_id_foreign` (`staff_user_id`),
  ADD KEY `staff_shifts_tenant_id_branch_id_shift_date_index` (`tenant_id`,`branch_id`,`shift_date`),
  ADD KEY `staff_shifts_tenant_id_staff_user_id_shift_date_index` (`tenant_id`,`staff_user_id`,`shift_date`),
  ADD KEY `staff_shifts_tenant_id_status_index` (`tenant_id`,`status`);

--
-- Indexes for table `staff_users`
--
ALTER TABLE `staff_users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `staff_users_tenant_id_email_unique` (`tenant_id`,`email`),
  ADD UNIQUE KEY `staff_users_uuid_unique` (`uuid`),
  ADD KEY `staff_users_default_branch_id_foreign` (`default_branch_id`),
  ADD KEY `staff_users_tenant_id_phone_index` (`tenant_id`,`phone`);

--
-- Indexes for table `staff_user_role`
--
ALTER TABLE `staff_user_role`
  ADD PRIMARY KEY (`staff_user_id`,`role_id`),
  ADD KEY `staff_user_role_role_id_foreign` (`role_id`);

--
-- Indexes for table `stock_balances`
--
ALTER TABLE `stock_balances`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `stock_balances_tenant_id_branch_id_part_id_unique` (`tenant_id`,`branch_id`,`part_id`),
  ADD KEY `stock_balances_branch_id_foreign` (`branch_id`),
  ADD KEY `stock_balances_part_id_foreign` (`part_id`);

--
-- Indexes for table `stock_movements`
--
ALTER TABLE `stock_movements`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `stock_movements_uuid_unique` (`uuid`),
  ADD KEY `stock_movements_branch_id_foreign` (`branch_id`),
  ADD KEY `stock_movements_part_id_foreign` (`part_id`),
  ADD KEY `stock_movements_tenant_id_branch_id_part_id_occurred_at_index` (`tenant_id`,`branch_id`,`part_id`,`occurred_at`),
  ADD KEY `stock_movements_work_order_id_index` (`work_order_id`);

--
-- Indexes for table `subscription_coupons`
--
ALTER TABLE `subscription_coupons`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `subscription_coupons_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `subscription_coupons_code_unique` (`code`),
  ADD KEY `subscription_coupons_is_active_ends_at_index` (`is_active`,`ends_at`),
  ADD KEY `subscription_coupons_discount_type_index` (`discount_type`);

--
-- Indexes for table `subscription_invoices`
--
ALTER TABLE `subscription_invoices`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `subscription_invoices_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `subscription_invoices_invoice_number_unique` (`invoice_number`),
  ADD KEY `subscription_invoices_plan_id_foreign` (`plan_id`),
  ADD KEY `subscription_invoices_tenant_id_status_index` (`tenant_id`,`status`),
  ADD KEY `subscription_invoices_invoice_date_status_index` (`invoice_date`,`status`),
  ADD KEY `subscription_invoices_due_date_status_index` (`due_date`,`status`);

--
-- Indexes for table `subscription_payments`
--
ALTER TABLE `subscription_payments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `subscription_payments_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `subscription_payments_receipt_number_unique` (`receipt_number`),
  ADD KEY `subscription_payments_subscription_invoice_id_foreign` (`subscription_invoice_id`),
  ADD KEY `subscription_payments_tenant_id_status_index` (`tenant_id`,`status`),
  ADD KEY `subscription_payments_paid_at_status_index` (`paid_at`,`status`),
  ADD KEY `subscription_payments_method_index` (`method`);

--
-- Indexes for table `subscription_tax_rates`
--
ALTER TABLE `subscription_tax_rates`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `subscription_tax_rates_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `subscription_tax_rates_code_unique` (`code`),
  ADD KEY `subscription_tax_rates_is_active_is_default_index` (`is_active`,`is_default`),
  ADD KEY `subscription_tax_rates_tax_type_index` (`tax_type`),
  ADD KEY `subscription_tax_rates_country_code_index` (`country_code`);

--
-- Indexes for table `suppliers`
--
ALTER TABLE `suppliers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `suppliers_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `suppliers_tenant_id_code_unique` (`tenant_id`,`code`),
  ADD KEY `suppliers_tenant_id_name_index` (`tenant_id`,`name`);

--
-- Indexes for table `supplier_payments`
--
ALTER TABLE `supplier_payments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `supplier_payments_tenant_id_branch_id_payment_number_unique` (`tenant_id`,`branch_id`,`payment_number`),
  ADD UNIQUE KEY `supplier_payments_uuid_unique` (`uuid`),
  ADD KEY `supplier_payments_branch_id_foreign` (`branch_id`),
  ADD KEY `supplier_payments_supplier_id_foreign` (`supplier_id`),
  ADD KEY `supplier_payments_purchase_order_id_foreign` (`purchase_order_id`),
  ADD KEY `supplier_payments_tenant_id_status_index` (`tenant_id`,`status`),
  ADD KEY `supplier_payments_tenant_id_payment_date_index` (`tenant_id`,`payment_date`),
  ADD KEY `supplier_payments_tenant_id_supplier_id_index` (`tenant_id`,`supplier_id`);

--
-- Indexes for table `tax_rates`
--
ALTER TABLE `tax_rates`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `tax_rates_tenant_id_code_unique` (`tenant_id`,`code`),
  ADD UNIQUE KEY `tax_rates_uuid_unique` (`uuid`);

--
-- Indexes for table `tenants`
--
ALTER TABLE `tenants`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `tenants_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `tenants_slug_unique` (`slug`),
  ADD KEY `tenants_plan_id_foreign` (`plan_id`);

--
-- Indexes for table `tenant_settings`
--
ALTER TABLE `tenant_settings`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `tenant_settings_tenant_id_key_unique` (`tenant_id`,`key`);

--
-- Indexes for table `tenant_subscriptions`
--
ALTER TABLE `tenant_subscriptions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `tenant_subscriptions_plan_id_foreign` (`plan_id`),
  ADD KEY `tenant_subscriptions_tenant_id_status_index` (`tenant_id`,`status`);

--
-- Indexes for table `vehicles`
--
ALTER TABLE `vehicles`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `vehicles_tenant_id_plate_no_normalized_unique` (`tenant_id`,`plate_no_normalized`),
  ADD UNIQUE KEY `vehicles_uuid_unique` (`uuid`),
  ADD KEY `vehicles_customer_id_foreign` (`customer_id`),
  ADD KEY `vehicles_tenant_id_customer_id_index` (`tenant_id`,`customer_id`),
  ADD KEY `vehicles_tenant_id_fleet_status_index` (`tenant_id`,`fleet_status`);

--
-- Indexes for table `vehicle_documents`
--
ALTER TABLE `vehicle_documents`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `vehicle_documents_uuid_unique` (`uuid`),
  ADD KEY `vehicle_documents_vehicle_id_foreign` (`vehicle_id`),
  ADD KEY `vehicle_documents_uploaded_by_staff_user_id_foreign` (`uploaded_by_staff_user_id`),
  ADD KEY `vehicle_documents_tenant_id_vehicle_id_index` (`tenant_id`,`vehicle_id`),
  ADD KEY `vehicle_documents_tenant_id_doc_type_index` (`tenant_id`,`doc_type`),
  ADD KEY `vehicle_documents_tenant_id_expires_on_index` (`tenant_id`,`expires_on`);

--
-- Indexes for table `warranty_claims`
--
ALTER TABLE `warranty_claims`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `warranty_claims_uuid_unique` (`uuid`),
  ADD UNIQUE KEY `warranty_claims_tenant_id_branch_id_claim_number_unique` (`tenant_id`,`branch_id`,`claim_number`),
  ADD KEY `warranty_claims_branch_id_foreign` (`branch_id`),
  ADD KEY `warranty_claims_customer_id_foreign` (`customer_id`),
  ADD KEY `warranty_claims_vehicle_id_foreign` (`vehicle_id`),
  ADD KEY `warranty_claims_warranty_service_id_foreign` (`warranty_service_id`),
  ADD KEY `warranty_claims_work_order_id_foreign` (`work_order_id`),
  ADD KEY `warranty_claims_reported_by_staff_user_id_foreign` (`reported_by_staff_user_id`),
  ADD KEY `warranty_claims_tenant_id_status_index` (`tenant_id`,`status`),
  ADD KEY `warranty_claims_tenant_id_claim_date_index` (`tenant_id`,`claim_date`),
  ADD KEY `warranty_claims_tenant_id_customer_id_index` (`tenant_id`,`customer_id`);

--
-- Indexes for table `warranty_services`
--
ALTER TABLE `warranty_services`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `warranty_services_tenant_id_code_unique` (`tenant_id`,`code`),
  ADD UNIQUE KEY `warranty_services_uuid_unique` (`uuid`),
  ADD KEY `warranty_services_service_id_foreign` (`service_id`),
  ADD KEY `warranty_services_tenant_id_is_active_index` (`tenant_id`,`is_active`);

--
-- Indexes for table `work_orders`
--
ALTER TABLE `work_orders`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `work_orders_tenant_id_branch_id_wo_number_unique` (`tenant_id`,`branch_id`,`wo_number`),
  ADD UNIQUE KEY `work_orders_uuid_unique` (`uuid`),
  ADD KEY `work_orders_branch_id_foreign` (`branch_id`),
  ADD KEY `work_orders_appointment_id_foreign` (`appointment_id`),
  ADD KEY `work_orders_customer_id_foreign` (`customer_id`),
  ADD KEY `work_orders_vehicle_id_foreign` (`vehicle_id`),
  ADD KEY `work_orders_tenant_id_branch_id_status_index` (`tenant_id`,`branch_id`,`status`),
  ADD KEY `work_orders_tenant_id_vehicle_id_index` (`tenant_id`,`vehicle_id`);

--
-- Indexes for table `work_order_inspections`
--
ALTER TABLE `work_order_inspections`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `work_order_inspections_uuid_unique` (`uuid`),
  ADD KEY `work_order_inspections_work_order_id_foreign` (`work_order_id`),
  ADD KEY `work_order_inspections_tenant_id_work_order_id_index` (`tenant_id`,`work_order_id`);

--
-- Indexes for table `work_order_lines`
--
ALTER TABLE `work_order_lines`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `work_order_lines_uuid_unique` (`uuid`),
  ADD KEY `work_order_lines_tenant_id_foreign` (`tenant_id`),
  ADD KEY `work_order_lines_work_order_id_foreign` (`work_order_id`),
  ADD KEY `work_order_lines_service_id_foreign` (`service_id`),
  ADD KEY `work_order_lines_part_id_foreign` (`part_id`),
  ADD KEY `work_order_lines_tax_rate_id_foreign` (`tax_rate_id`);

--
-- Indexes for table `work_order_status_history`
--
ALTER TABLE `work_order_status_history`
  ADD PRIMARY KEY (`id`),
  ADD KEY `work_order_status_history_tenant_id_foreign` (`tenant_id`),
  ADD KEY `work_order_status_history_work_order_id_foreign` (`work_order_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `appointments`
--
ALTER TABLE `appointments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `audit_logs`
--
ALTER TABLE `audit_logs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `bays`
--
ALTER TABLE `bays`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `branches`
--
ALTER TABLE `branches`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `branch_holidays`
--
ALTER TABLE `branch_holidays`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `branch_working_hours`
--
ALTER TABLE `branch_working_hours`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

--
-- AUTO_INCREMENT for table `customers`
--
ALTER TABLE `customers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `customer_groups`
--
ALTER TABLE `customer_groups`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `customer_group_customer`
--
ALTER TABLE `customer_group_customer`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `customer_users`
--
ALTER TABLE `customer_users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `device_registrations`
--
ALTER TABLE `device_registrations`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `estimates`
--
ALTER TABLE `estimates`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `estimate_lines`
--
ALTER TABLE `estimate_lines`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `expenses`
--
ALTER TABLE `expenses`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `failed_jobs`
--
ALTER TABLE `failed_jobs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `feature_flags`
--
ALTER TABLE `feature_flags`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `fleet_accounts`
--
ALTER TABLE `fleet_accounts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `fleet_contracts`
--
ALTER TABLE `fleet_contracts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `inspection_templates`
--
ALTER TABLE `inspection_templates`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `invoices`
--
ALTER TABLE `invoices`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `invoice_lines`
--
ALTER TABLE `invoice_lines`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=25;

--
-- AUTO_INCREMENT for table `jobs`
--
ALTER TABLE `jobs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `loyalty_members`
--
ALTER TABLE `loyalty_members`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `loyalty_point_entries`
--
ALTER TABLE `loyalty_point_entries`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `loyalty_programs`
--
ALTER TABLE `loyalty_programs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `loyalty_tiers`
--
ALTER TABLE `loyalty_tiers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `marketing_coupons`
--
ALTER TABLE `marketing_coupons`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `marketing_promotions`
--
ALTER TABLE `marketing_promotions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `migrations`
--
ALTER TABLE `migrations`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=42;

--
-- AUTO_INCREMENT for table `number_series`
--
ALTER TABLE `number_series`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=31;

--
-- AUTO_INCREMENT for table `parts`
--
ALTER TABLE `parts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `payments`
--
ALTER TABLE `payments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `payment_allocations`
--
ALTER TABLE `payment_allocations`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `permissions`
--
ALTER TABLE `permissions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=36;

--
-- AUTO_INCREMENT for table `personal_access_tokens`
--
ALTER TABLE `personal_access_tokens`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `plans`
--
ALTER TABLE `plans`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `plan_entitlements`
--
ALTER TABLE `plan_entitlements`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `platform_backup_runs`
--
ALTER TABLE `platform_backup_runs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `platform_email_providers`
--
ALTER TABLE `platform_email_providers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `platform_payment_gateways`
--
ALTER TABLE `platform_payment_gateways`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `platform_settings`
--
ALTER TABLE `platform_settings`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `platform_sms_providers`
--
ALTER TABLE `platform_sms_providers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `platform_users`
--
ALTER TABLE `platform_users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `platform_whatsapp_providers`
--
ALTER TABLE `platform_whatsapp_providers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `purchase_orders`
--
ALTER TABLE `purchase_orders`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `purchase_order_lines`
--
ALTER TABLE `purchase_order_lines`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `purchase_returns`
--
ALTER TABLE `purchase_returns`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `purchase_return_lines`
--
ALTER TABLE `purchase_return_lines`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `roles`
--
ALTER TABLE `roles`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=31;

--
-- AUTO_INCREMENT for table `services`
--
ALTER TABLE `services`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `service_categories`
--
ALTER TABLE `service_categories`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `service_packages`
--
ALTER TABLE `service_packages`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `service_package_items`
--
ALTER TABLE `service_package_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `staff_attendance`
--
ALTER TABLE `staff_attendance`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `staff_invites`
--
ALTER TABLE `staff_invites`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `staff_shifts`
--
ALTER TABLE `staff_shifts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `staff_users`
--
ALTER TABLE `staff_users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=15;

--
-- AUTO_INCREMENT for table `stock_balances`
--
ALTER TABLE `stock_balances`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `stock_movements`
--
ALTER TABLE `stock_movements`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `subscription_coupons`
--
ALTER TABLE `subscription_coupons`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `subscription_invoices`
--
ALTER TABLE `subscription_invoices`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `subscription_payments`
--
ALTER TABLE `subscription_payments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

--
-- AUTO_INCREMENT for table `subscription_tax_rates`
--
ALTER TABLE `subscription_tax_rates`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `suppliers`
--
ALTER TABLE `suppliers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `supplier_payments`
--
ALTER TABLE `supplier_payments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `tax_rates`
--
ALTER TABLE `tax_rates`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `tenants`
--
ALTER TABLE `tenants`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `tenant_settings`
--
ALTER TABLE `tenant_settings`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `tenant_subscriptions`
--
ALTER TABLE `tenant_subscriptions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `vehicles`
--
ALTER TABLE `vehicles`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `vehicle_documents`
--
ALTER TABLE `vehicle_documents`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `warranty_claims`
--
ALTER TABLE `warranty_claims`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `warranty_services`
--
ALTER TABLE `warranty_services`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `work_orders`
--
ALTER TABLE `work_orders`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `work_order_inspections`
--
ALTER TABLE `work_order_inspections`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `work_order_lines`
--
ALTER TABLE `work_order_lines`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=25;

--
-- AUTO_INCREMENT for table `work_order_status_history`
--
ALTER TABLE `work_order_status_history`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `appointments`
--
ALTER TABLE `appointments`
  ADD CONSTRAINT `appointments_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `appointments_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `appointments_service_id_foreign` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `appointments_service_package_id_foreign` FOREIGN KEY (`service_package_id`) REFERENCES `service_packages` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `appointments_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `appointments_vehicle_id_foreign` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles` (`id`),
  ADD CONSTRAINT `appointments_work_order_id_foreign` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD CONSTRAINT `audit_logs_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `bays`
--
ALTER TABLE `bays`
  ADD CONSTRAINT `bays_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `bays_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `branches`
--
ALTER TABLE `branches`
  ADD CONSTRAINT `branches_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `branch_holidays`
--
ALTER TABLE `branch_holidays`
  ADD CONSTRAINT `branch_holidays_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `branch_holidays_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `branch_staff_user`
--
ALTER TABLE `branch_staff_user`
  ADD CONSTRAINT `branch_staff_user_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `branch_staff_user_staff_user_id_foreign` FOREIGN KEY (`staff_user_id`) REFERENCES `staff_users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `branch_working_hours`
--
ALTER TABLE `branch_working_hours`
  ADD CONSTRAINT `branch_working_hours_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `branch_working_hours_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `customers`
--
ALTER TABLE `customers`
  ADD CONSTRAINT `customers_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `customer_groups`
--
ALTER TABLE `customer_groups`
  ADD CONSTRAINT `customer_groups_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `customer_group_customer`
--
ALTER TABLE `customer_group_customer`
  ADD CONSTRAINT `customer_group_customer_customer_group_id_foreign` FOREIGN KEY (`customer_group_id`) REFERENCES `customer_groups` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `customer_group_customer_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `customer_group_customer_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `customer_users`
--
ALTER TABLE `customer_users`
  ADD CONSTRAINT `customer_users_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `device_registrations`
--
ALTER TABLE `device_registrations`
  ADD CONSTRAINT `device_registrations_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `estimates`
--
ALTER TABLE `estimates`
  ADD CONSTRAINT `estimates_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `estimates_created_by_staff_user_id_foreign` FOREIGN KEY (`created_by_staff_user_id`) REFERENCES `staff_users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `estimates_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `estimates_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `estimates_vehicle_id_foreign` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `estimates_work_order_id_foreign` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `estimate_lines`
--
ALTER TABLE `estimate_lines`
  ADD CONSTRAINT `estimate_lines_estimate_id_foreign` FOREIGN KEY (`estimate_id`) REFERENCES `estimates` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `estimate_lines_tax_rate_id_foreign` FOREIGN KEY (`tax_rate_id`) REFERENCES `tax_rates` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `estimate_lines_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `estimate_lines_work_order_line_id_foreign` FOREIGN KEY (`work_order_line_id`) REFERENCES `work_order_lines` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `expenses`
--
ALTER TABLE `expenses`
  ADD CONSTRAINT `expenses_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `expenses_recorded_by_staff_user_id_foreign` FOREIGN KEY (`recorded_by_staff_user_id`) REFERENCES `staff_users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `expenses_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `feature_flags`
--
ALTER TABLE `feature_flags`
  ADD CONSTRAINT `feature_flags_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `fleet_accounts`
--
ALTER TABLE `fleet_accounts`
  ADD CONSTRAINT `fleet_accounts_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `fleet_accounts_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `fleet_contracts`
--
ALTER TABLE `fleet_contracts`
  ADD CONSTRAINT `fleet_contracts_fleet_account_id_foreign` FOREIGN KEY (`fleet_account_id`) REFERENCES `fleet_accounts` (`id`),
  ADD CONSTRAINT `fleet_contracts_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `inspection_templates`
--
ALTER TABLE `inspection_templates`
  ADD CONSTRAINT `inspection_templates_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `invoices`
--
ALTER TABLE `invoices`
  ADD CONSTRAINT `invoices_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `invoices_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `invoices_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `invoices_work_order_id_foreign` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders` (`id`);

--
-- Constraints for table `invoice_lines`
--
ALTER TABLE `invoice_lines`
  ADD CONSTRAINT `invoice_lines_invoice_id_foreign` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `invoice_lines_tax_rate_id_foreign` FOREIGN KEY (`tax_rate_id`) REFERENCES `tax_rates` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `invoice_lines_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `invoice_lines_work_order_line_id_foreign` FOREIGN KEY (`work_order_line_id`) REFERENCES `work_order_lines` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `loyalty_members`
--
ALTER TABLE `loyalty_members`
  ADD CONSTRAINT `loyalty_members_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `loyalty_members_loyalty_tier_id_foreign` FOREIGN KEY (`loyalty_tier_id`) REFERENCES `loyalty_tiers` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `loyalty_members_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `loyalty_point_entries`
--
ALTER TABLE `loyalty_point_entries`
  ADD CONSTRAINT `loyalty_point_entries_loyalty_member_id_foreign` FOREIGN KEY (`loyalty_member_id`) REFERENCES `loyalty_members` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `loyalty_point_entries_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `loyalty_programs`
--
ALTER TABLE `loyalty_programs`
  ADD CONSTRAINT `loyalty_programs_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `loyalty_tiers`
--
ALTER TABLE `loyalty_tiers`
  ADD CONSTRAINT `loyalty_tiers_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `marketing_coupons`
--
ALTER TABLE `marketing_coupons`
  ADD CONSTRAINT `marketing_coupons_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `marketing_promotions`
--
ALTER TABLE `marketing_promotions`
  ADD CONSTRAINT `marketing_promotions_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `number_series`
--
ALTER TABLE `number_series`
  ADD CONSTRAINT `number_series_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `number_series_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `parts`
--
ALTER TABLE `parts`
  ADD CONSTRAINT `parts_tax_rate_id_foreign` FOREIGN KEY (`tax_rate_id`) REFERENCES `tax_rates` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `parts_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `payments`
--
ALTER TABLE `payments`
  ADD CONSTRAINT `payments_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `payments_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `payments_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `payment_allocations`
--
ALTER TABLE `payment_allocations`
  ADD CONSTRAINT `payment_allocations_invoice_id_foreign` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `payment_allocations_payment_id_foreign` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `payment_allocations_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `plan_entitlements`
--
ALTER TABLE `plan_entitlements`
  ADD CONSTRAINT `plan_entitlements_plan_id_foreign` FOREIGN KEY (`plan_id`) REFERENCES `plans` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `platform_backup_runs`
--
ALTER TABLE `platform_backup_runs`
  ADD CONSTRAINT `platform_backup_runs_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `platform_users` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `purchase_orders`
--
ALTER TABLE `purchase_orders`
  ADD CONSTRAINT `purchase_orders_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `purchase_orders_supplier_id_foreign` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `purchase_orders_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `purchase_order_lines`
--
ALTER TABLE `purchase_order_lines`
  ADD CONSTRAINT `purchase_order_lines_part_id_foreign` FOREIGN KEY (`part_id`) REFERENCES `parts` (`id`),
  ADD CONSTRAINT `purchase_order_lines_purchase_order_id_foreign` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `purchase_order_lines_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `purchase_returns`
--
ALTER TABLE `purchase_returns`
  ADD CONSTRAINT `purchase_returns_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `purchase_returns_purchase_order_id_foreign` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `purchase_returns_supplier_id_foreign` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `purchase_returns_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `purchase_return_lines`
--
ALTER TABLE `purchase_return_lines`
  ADD CONSTRAINT `purchase_return_lines_part_id_foreign` FOREIGN KEY (`part_id`) REFERENCES `parts` (`id`),
  ADD CONSTRAINT `purchase_return_lines_purchase_return_id_foreign` FOREIGN KEY (`purchase_return_id`) REFERENCES `purchase_returns` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `purchase_return_lines_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `roles`
--
ALTER TABLE `roles`
  ADD CONSTRAINT `roles_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `role_permission`
--
ALTER TABLE `role_permission`
  ADD CONSTRAINT `role_permission_permission_id_foreign` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `role_permission_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `services`
--
ALTER TABLE `services`
  ADD CONSTRAINT `services_service_category_id_foreign` FOREIGN KEY (`service_category_id`) REFERENCES `service_categories` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `services_tax_rate_id_foreign` FOREIGN KEY (`tax_rate_id`) REFERENCES `tax_rates` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `services_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `service_categories`
--
ALTER TABLE `service_categories`
  ADD CONSTRAINT `service_categories_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `service_packages`
--
ALTER TABLE `service_packages`
  ADD CONSTRAINT `service_packages_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `service_package_items`
--
ALTER TABLE `service_package_items`
  ADD CONSTRAINT `service_package_items_service_id_foreign` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `service_package_items_service_package_id_foreign` FOREIGN KEY (`service_package_id`) REFERENCES `service_packages` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `service_package_items_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `staff_attendance`
--
ALTER TABLE `staff_attendance`
  ADD CONSTRAINT `staff_attendance_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `staff_attendance_recorded_by_staff_user_id_foreign` FOREIGN KEY (`recorded_by_staff_user_id`) REFERENCES `staff_users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `staff_attendance_staff_user_id_foreign` FOREIGN KEY (`staff_user_id`) REFERENCES `staff_users` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `staff_attendance_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `staff_invites`
--
ALTER TABLE `staff_invites`
  ADD CONSTRAINT `staff_invites_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `staff_invites_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `staff_shifts`
--
ALTER TABLE `staff_shifts`
  ADD CONSTRAINT `staff_shifts_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `staff_shifts_staff_user_id_foreign` FOREIGN KEY (`staff_user_id`) REFERENCES `staff_users` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `staff_shifts_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `staff_users`
--
ALTER TABLE `staff_users`
  ADD CONSTRAINT `staff_users_default_branch_id_foreign` FOREIGN KEY (`default_branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `staff_users_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `staff_user_role`
--
ALTER TABLE `staff_user_role`
  ADD CONSTRAINT `staff_user_role_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `staff_user_role_staff_user_id_foreign` FOREIGN KEY (`staff_user_id`) REFERENCES `staff_users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `stock_balances`
--
ALTER TABLE `stock_balances`
  ADD CONSTRAINT `stock_balances_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `stock_balances_part_id_foreign` FOREIGN KEY (`part_id`) REFERENCES `parts` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `stock_balances_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `stock_movements`
--
ALTER TABLE `stock_movements`
  ADD CONSTRAINT `stock_movements_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `stock_movements_part_id_foreign` FOREIGN KEY (`part_id`) REFERENCES `parts` (`id`),
  ADD CONSTRAINT `stock_movements_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `subscription_invoices`
--
ALTER TABLE `subscription_invoices`
  ADD CONSTRAINT `subscription_invoices_plan_id_foreign` FOREIGN KEY (`plan_id`) REFERENCES `plans` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `subscription_invoices_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `subscription_payments`
--
ALTER TABLE `subscription_payments`
  ADD CONSTRAINT `subscription_payments_subscription_invoice_id_foreign` FOREIGN KEY (`subscription_invoice_id`) REFERENCES `subscription_invoices` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `subscription_payments_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `suppliers`
--
ALTER TABLE `suppliers`
  ADD CONSTRAINT `suppliers_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `supplier_payments`
--
ALTER TABLE `supplier_payments`
  ADD CONSTRAINT `supplier_payments_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `supplier_payments_purchase_order_id_foreign` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `supplier_payments_supplier_id_foreign` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`),
  ADD CONSTRAINT `supplier_payments_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `tax_rates`
--
ALTER TABLE `tax_rates`
  ADD CONSTRAINT `tax_rates_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `tenants`
--
ALTER TABLE `tenants`
  ADD CONSTRAINT `tenants_plan_id_foreign` FOREIGN KEY (`plan_id`) REFERENCES `plans` (`id`);

--
-- Constraints for table `tenant_settings`
--
ALTER TABLE `tenant_settings`
  ADD CONSTRAINT `tenant_settings_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `tenant_subscriptions`
--
ALTER TABLE `tenant_subscriptions`
  ADD CONSTRAINT `tenant_subscriptions_plan_id_foreign` FOREIGN KEY (`plan_id`) REFERENCES `plans` (`id`),
  ADD CONSTRAINT `tenant_subscriptions_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `vehicles`
--
ALTER TABLE `vehicles`
  ADD CONSTRAINT `vehicles_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `vehicles_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `vehicle_documents`
--
ALTER TABLE `vehicle_documents`
  ADD CONSTRAINT `vehicle_documents_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `vehicle_documents_uploaded_by_staff_user_id_foreign` FOREIGN KEY (`uploaded_by_staff_user_id`) REFERENCES `staff_users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `vehicle_documents_vehicle_id_foreign` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `warranty_claims`
--
ALTER TABLE `warranty_claims`
  ADD CONSTRAINT `warranty_claims_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `warranty_claims_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `warranty_claims_reported_by_staff_user_id_foreign` FOREIGN KEY (`reported_by_staff_user_id`) REFERENCES `staff_users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `warranty_claims_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `warranty_claims_vehicle_id_foreign` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `warranty_claims_warranty_service_id_foreign` FOREIGN KEY (`warranty_service_id`) REFERENCES `warranty_services` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `warranty_claims_work_order_id_foreign` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `warranty_services`
--
ALTER TABLE `warranty_services`
  ADD CONSTRAINT `warranty_services_service_id_foreign` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `warranty_services_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `work_orders`
--
ALTER TABLE `work_orders`
  ADD CONSTRAINT `work_orders_appointment_id_foreign` FOREIGN KEY (`appointment_id`) REFERENCES `appointments` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `work_orders_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  ADD CONSTRAINT `work_orders_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `work_orders_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `work_orders_vehicle_id_foreign` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles` (`id`);

--
-- Constraints for table `work_order_inspections`
--
ALTER TABLE `work_order_inspections`
  ADD CONSTRAINT `work_order_inspections_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `work_order_inspections_work_order_id_foreign` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `work_order_lines`
--
ALTER TABLE `work_order_lines`
  ADD CONSTRAINT `work_order_lines_part_id_foreign` FOREIGN KEY (`part_id`) REFERENCES `parts` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `work_order_lines_service_id_foreign` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `work_order_lines_tax_rate_id_foreign` FOREIGN KEY (`tax_rate_id`) REFERENCES `tax_rates` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `work_order_lines_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `work_order_lines_work_order_id_foreign` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `work_order_status_history`
--
ALTER TABLE `work_order_status_history`
  ADD CONSTRAINT `work_order_status_history_tenant_id_foreign` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `work_order_status_history_work_order_id_foreign` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
