"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SeedDataService = void 0;
const database_1 = require("./database");
const jwt_service_1 = require("../auth/jwt.service");
const COMMON_ADMIN_PASSWORD = 'admin2026$';
class SeedDataService {
    static getSeedAccountsFromEnv() {
        return [
            {
                email: process.env.SEED_ADMIN_RH_EMAIL || 'adminrh@mystagedz.com',
                password: process.env.SEED_ADMIN_RH_PASSWORD || COMMON_ADMIN_PASSWORD,
                role: process.env.SEED_ADMIN_RH_ROLE || 'super_admin',
                firstName: 'Admin',
                lastName: 'RH',
                username: 'adminrh',
                adminPanel: process.env.SEED_ADMIN_RH_PANEL || 'main'
            },
            {
                email: process.env.SEED_ADMIN_SAJIDA_EMAIL || 'sajida@mystagedz.com',
                password: process.env.SEED_ADMIN_SAJIDA_PASSWORD || COMMON_ADMIN_PASSWORD,
                role: process.env.SEED_ADMIN_SAJIDA_ROLE || 'super_admin',
                firstName: 'Sajida',
                lastName: 'MyStageDz',
                username: 'sajida',
                adminPanel: process.env.SEED_ADMIN_SAJIDA_PANEL || 'main'
            },
            {
                email: process.env.SEED_ADMIN_HANA_EMAIL || 'hana@mystagedz.com',
                password: process.env.SEED_ADMIN_HANA_PASSWORD || COMMON_ADMIN_PASSWORD,
                role: process.env.SEED_ADMIN_HANA_ROLE || 'super_admin',
                firstName: 'Hana',
                lastName: 'MyStageDz',
                username: 'hana',
                adminPanel: process.env.SEED_ADMIN_HANA_PANEL || 'main'
            },
            {
                email: process.env.SEED_ADMIN_ETUDIANT_EMAIL || 'etudiant@mystagedz.com',
                password: process.env.SEED_ADMIN_ETUDIANT_PASSWORD || COMMON_ADMIN_PASSWORD,
                role: process.env.SEED_ADMIN_ETUDIANT_ROLE || 'admin',
                firstName: 'Admin',
                lastName: 'Etudiants',
                username: 'etudiant',
                adminPanel: process.env.SEED_ADMIN_ETUDIANT_PANEL || 'student'
            },
            {
                email: process.env.SEED_ADMIN_ENCADREUR_EMAIL || 'encadreur@mystagedz.com',
                password: process.env.SEED_ADMIN_ENCADREUR_PASSWORD || COMMON_ADMIN_PASSWORD,
                role: process.env.SEED_ADMIN_ENCADREUR_ROLE || 'admin',
                firstName: 'Admin',
                lastName: 'Encadreurs',
                username: 'encadreur',
                adminPanel: process.env.SEED_ADMIN_ENCADREUR_PANEL || 'supervisor'
            }
        ];
    }
    static get seedAccounts() {
        return this.getSeedAccountsFromEnv();
    }
    static async seedAllAccounts() {
        console.log('🌱 Starting database seeding...');
        try {
            for (const account of this.seedAccounts) {
                await this.createSeedAccount(account);
            }
            console.log('✅ Database seeding completed successfully!');
            console.log('\n📋 Created Admin Accounts:');
            console.log('═══════════════════════════════════════════════════════════════');
            this.seedAccounts.forEach((account, index) => {
                console.log(`${index + 1}. ${account.email}`);
                console.log(`   Role: ${account.role} | Panel: ${account.adminPanel || 'default'}`);
                console.log(`   Password: ${account.password}`);
                console.log('───────────────────────────────────────────────────────────────');
            });
            console.log('\nSuper Admins (Full Access):');
            console.log(`   - adminrh@mystagedz.com (${COMMON_ADMIN_PASSWORD})`);
            console.log(`   - sajida@mystagedz.com (${COMMON_ADMIN_PASSWORD})`);
            console.log(`   - hana@mystagedz.com (${COMMON_ADMIN_PASSWORD})`);
            console.log('\nPanel Admins:');
            console.log(`   - etudiant@mystagedz.com (${COMMON_ADMIN_PASSWORD}) - Student Panel`);
            console.log(`   - encadreur@mystagedz.com (${COMMON_ADMIN_PASSWORD}) - Supervisor Panel`);
            console.log('\n⚠️  Remember to change default passwords in production!');
        }
        catch (error) {
            console.error('❌ Database seeding failed:', error);
            throw error;
        }
    }
    static async createSeedAccount(account) {
        try {
            const existingUser = await jwt_service_1.JWTService.findUserByEmail(account.email);
            const hashedPassword = await jwt_service_1.JWTService.hashPassword(account.password);
            if (existingUser) {
                await database_1.database.query(`UPDATE users SET password_hash = ?, role = ? WHERE email = ?`, [hashedPassword, account.role, account.email]);
                console.log(`🔄 Updated seed account: ${account.email} (${account.role})`);
                return;
            }
            await database_1.database.query(`
          INSERT INTO users (
            email, 
            username, 
            first_name, 
            last_name, 
            password_hash, 
            role
          ) VALUES (?, ?, ?, ?, ?, ?)
        `, [
                account.email,
                account.username,
                account.firstName,
                account.lastName,
                hashedPassword,
                account.role
            ]);
            console.log(`✅ Created seed account: ${account.email} (${account.role})`);
        }
        catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                console.log(`ℹ️  User ${account.email} already exists, skipping...`);
            }
            else {
                console.error(`❌ Failed to create seed account ${account.email}:`, error);
                throw error;
            }
        }
    }
    static async resetSeedData() {
        console.log('🔄 Resetting seed data...');
        try {
            for (const account of this.seedAccounts) {
                await database_1.database.query('DELETE FROM users WHERE email = ?', [account.email]);
            }
            await this.seedAllAccounts();
            console.log('✅ Seed data reset completed!');
        }
        catch (error) {
            console.error('❌ Failed to reset seed data:', error);
            throw error;
        }
    }
    static async getSeedAccounts() {
        return this.seedAccounts;
    }
    static async verifySeedAccounts() {
        console.log('🔍 Verifying seed accounts...');
        try {
            let allExist = true;
            for (const account of this.seedAccounts) {
                const user = await jwt_service_1.JWTService.findUserByEmail(account.email);
                if (user) {
                    console.log(`✅ ${account.email} exists`);
                }
                else {
                    console.log(`❌ ${account.email} missing`);
                    allExist = false;
                }
            }
            if (allExist) {
                console.log('✅ All seed accounts verified successfully!');
            }
            else {
                console.log('⚠️  Some seed accounts are missing. Run seeding to create them.');
            }
        }
        catch (error) {
            console.error('❌ Failed to verify seed accounts:', error);
            throw error;
        }
    }
    static async createCustomAccount(accountData) {
        try {
            const username = accountData.email.split('@')[0];
            const account = {
                ...accountData,
                username
            };
            await this.createSeedAccount(account);
            console.log(`✅ Created custom account: ${account.email}`);
        }
        catch (error) {
            console.error(`❌ Failed to create custom account:`, error);
            throw error;
        }
    }
    static async getAccountStats() {
        try {
            const totalUsers = await database_1.database.query('SELECT COUNT(*) as count FROM users');
            const activeUsers = await database_1.database.query('SELECT COUNT(*) as count FROM users WHERE is_active = true');
            const verifiedUsers = await database_1.database.query('SELECT COUNT(*) as count FROM users WHERE email_verified = true');
            const roleStats = await database_1.database.query('SELECT role, COUNT(*) as count FROM users GROUP BY role');
            console.log('\n📊 Account Statistics:');
            console.log(`Total Users: ${totalUsers[0].count}`);
            console.log(`Active Users: ${activeUsers[0].count}`);
            console.log(`Verified Users: ${verifiedUsers[0].count}`);
            console.log('\n👥 Users by Role:');
            roleStats.forEach(stat => {
                console.log(`${stat.role}: ${stat.count}`);
            });
        }
        catch (error) {
            console.error('❌ Failed to get account stats:', error);
            throw error;
        }
    }
}
exports.SeedDataService = SeedDataService;
exports.default = SeedDataService;
