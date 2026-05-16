import { database } from './database';
import { JWTService } from '../auth/jwt.service';

const COMMON_ADMIN_PASSWORD = 'admin2026$';

export interface SeedAccount {
  email: string;
  password: string;
  role: 'super_admin' | 'admin' | 'supervisor' | 'student' | 'moderator';
  firstName: string;
  lastName: string;
  username: string;
  adminPanel?: 'main' | 'student' | 'supervisor';
}

export class SeedDataService {
  private static getSeedAccountsFromEnv(): SeedAccount[] {
    return [
      {
        email: process.env.SEED_ADMIN_RH_EMAIL || 'adminrh@mystagedz.com',
        password: process.env.SEED_ADMIN_RH_PASSWORD || COMMON_ADMIN_PASSWORD,
        role: (process.env.SEED_ADMIN_RH_ROLE as any) || 'super_admin',
        firstName: 'Admin',
        lastName: 'RH',
        username: 'adminrh',
        adminPanel: (process.env.SEED_ADMIN_RH_PANEL as any) || 'main'
      },
      {
        email: process.env.SEED_ADMIN_SAJIDA_EMAIL || 'sajida@mystagedz.com',
        password: process.env.SEED_ADMIN_SAJIDA_PASSWORD || COMMON_ADMIN_PASSWORD,
        role: (process.env.SEED_ADMIN_SAJIDA_ROLE as any) || 'super_admin',
        firstName: 'Sajida',
        lastName: 'MyStageDz',
        username: 'sajida',
        adminPanel: (process.env.SEED_ADMIN_SAJIDA_PANEL as any) || 'main'
      },
      {
        email: process.env.SEED_ADMIN_HANA_EMAIL || 'hana@mystagedz.com',
        password: process.env.SEED_ADMIN_HANA_PASSWORD || COMMON_ADMIN_PASSWORD,
        role: (process.env.SEED_ADMIN_HANA_ROLE as any) || 'super_admin',
        firstName: 'Hana',
        lastName: 'MyStageDz',
        username: 'hana',
        adminPanel: (process.env.SEED_ADMIN_HANA_PANEL as any) || 'main'
      },
      {
        email: process.env.SEED_ADMIN_ETUDIANT_EMAIL || 'etudiant@mystagedz.com',
        password: process.env.SEED_ADMIN_ETUDIANT_PASSWORD || COMMON_ADMIN_PASSWORD,
        role: (process.env.SEED_ADMIN_ETUDIANT_ROLE as any) || 'admin',
        firstName: 'Admin',
        lastName: 'Etudiants',
        username: 'etudiant',
        adminPanel: (process.env.SEED_ADMIN_ETUDIANT_PANEL as any) || 'student'
      },
      {
        email: process.env.SEED_ADMIN_ENCADREUR_EMAIL || 'encadreur@mystagedz.com',
        password: process.env.SEED_ADMIN_ENCADREUR_PASSWORD || COMMON_ADMIN_PASSWORD,
        role: (process.env.SEED_ADMIN_ENCADREUR_ROLE as any) || 'admin',
        firstName: 'Admin',
        lastName: 'Encadreurs',
        username: 'encadreur',
        adminPanel: (process.env.SEED_ADMIN_ENCADREUR_PANEL as any) || 'supervisor'
      }
    ];
  }

  private static get seedAccounts(): SeedAccount[] {
    return this.getSeedAccountsFromEnv();
  }

  static async seedAllAccounts(): Promise<void> {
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
      
    } catch (error) {
      console.error('❌ Database seeding failed:', error);
      throw error;
    }
  }

  private static async createSeedAccount(account: SeedAccount): Promise<void> {
    try {
      // Check if user already exists
      const existingUser = await JWTService.findUserByEmail(account.email);
      
      // Hash password
      const hashedPassword = await JWTService.hashPassword(account.password);

      if (existingUser) {
        // Update existing user with new password and role only (production schema may differ)
        await database.query(
          `UPDATE users SET password_hash = ?, role = ? WHERE email = ?`,
          [hashedPassword, account.role, account.email]
        );
        console.log(`🔄 Updated seed account: ${account.email} (${account.role})`);
        return;
      }

      // Insert new user into database (compatible with existing schema)
      await database.query(
        `
          INSERT INTO users (
            email, 
            username, 
            first_name, 
            last_name, 
            password_hash, 
            role
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
        [
          account.email,
          account.username,
          account.firstName,
          account.lastName,
          hashedPassword,
          account.role
        ]
      );

      console.log(`✅ Created seed account: ${account.email} (${account.role})`);
      
    } catch (error: any) {
      if (error.code === 'ER_DUP_ENTRY') {
        console.log(`ℹ️  User ${account.email} already exists, skipping...`);
      } else {
        console.error(`❌ Failed to create seed account ${account.email}:`, error);
        throw error;
      }
    }
  }

  static async resetSeedData(): Promise<void> {
    console.log('🔄 Resetting seed data...');
    
    try {
      // Delete existing seed accounts
      for (const account of this.seedAccounts) {
        await database.query(
          'DELETE FROM users WHERE email = ?',
          [account.email]
        );
      }
      
      // Recreate seed accounts
      await this.seedAllAccounts();
      
      console.log('✅ Seed data reset completed!');
      
    } catch (error) {
      console.error('❌ Failed to reset seed data:', error);
      throw error;
    }
  }

  static async getSeedAccounts(): Promise<SeedAccount[]> {
    return this.seedAccounts;
  }

  static async verifySeedAccounts(): Promise<void> {
    console.log('🔍 Verifying seed accounts...');
    
    try {
      let allExist = true;
      
      for (const account of this.seedAccounts) {
        const user = await JWTService.findUserByEmail(account.email);
        
        if (user) {
          console.log(`✅ ${account.email} exists`);
        } else {
          console.log(`❌ ${account.email} missing`);
          allExist = false;
        }
      }
      
      if (allExist) {
        console.log('✅ All seed accounts verified successfully!');
      } else {
        console.log('⚠️  Some seed accounts are missing. Run seeding to create them.');
      }
      
    } catch (error) {
      console.error('❌ Failed to verify seed accounts:', error);
      throw error;
    }
  }

  static async createCustomAccount(accountData: Omit<SeedAccount, 'username'>): Promise<void> {
    try {
      // Generate username from email if not provided
      const username = accountData.email.split('@')[0];
      
      const account: SeedAccount = {
        ...accountData,
        username
      };
      
      await this.createSeedAccount(account);
      console.log(`✅ Created custom account: ${account.email}`);
      
    } catch (error) {
      console.error(`❌ Failed to create custom account:`, error);
      throw error;
    }
  }

  static async getAccountStats(): Promise<void> {
    try {
      const totalUsers = await database.query('SELECT COUNT(*) as count FROM users') as any[];
      const activeUsers = await database.query('SELECT COUNT(*) as count FROM users WHERE is_active = true') as any[];
      const verifiedUsers = await database.query('SELECT COUNT(*) as count FROM users WHERE email_verified = true') as any[];
      
      const roleStats = await database.query(
        'SELECT role, COUNT(*) as count FROM users GROUP BY role'
      ) as any[];
      
      console.log('\n📊 Account Statistics:');
      console.log(`Total Users: ${totalUsers[0].count}`);
      console.log(`Active Users: ${activeUsers[0].count}`);
      console.log(`Verified Users: ${verifiedUsers[0].count}`);
      
      console.log('\n👥 Users by Role:');
      roleStats.forEach(stat => {
        console.log(`${stat.role}: ${stat.count}`);
      });
      
    } catch (error) {
      console.error('❌ Failed to get account stats:', error);
      throw error;
    }
  }
}

// Export for use in main application
export default SeedDataService;
