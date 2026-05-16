import nodemailer from "nodemailer";
import { createLogger, transports, format } from "winston";

export interface EmailConfig {
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    auth: {
      user: string;
      pass: string;
    };
  };
  imap: {
    host: string;
    port: number;
    secure: boolean;
    auth: {
      user: string;
      pass: string;
    };
  };
  pop3: {
    host: string;
    port: number;
    secure: boolean;
    auth: {
      user: string;
      pass: string;
    };
  };
}

class EmailService {
  private config: EmailConfig;
  private transporter: nodemailer.Transporter | null = null;
  private logger = createLogger({
    level: "info",
    format: format.combine(
      format.timestamp(),
      format.printf(
        ({ timestamp, level, message }) =>
          `${timestamp} [${level}] EmailService: ${message}`,
      ),
    ),
    transports: [
      new transports.Console(),
      new transports.File({ filename: "logs/email.log" }),
    ],
  });

  constructor() {
    this.config = {
      smtp: {
        host: process.env.SMTP_HOST || "mail.mystagedz.com",
        port: parseInt(process.env.SMTP_PORT || "465"),
        secure: process.env.SMTP_SECURE === "true",
        auth: {
          user: process.env.SMTP_USER || "noreply@mystagedz.com",
          pass: process.env.SMTP_PASSWORD || "",
        },
      },
      imap: {
        host: process.env.IMAP_HOST || "mail.mystagedz.com",
        port: parseInt(process.env.IMAP_PORT || "993"),
        secure: process.env.IMAP_SECURE === "true",
        auth: {
          user: process.env.IMAP_USER || "noreply@mystagedz.com",
          pass: process.env.IMAP_PASSWORD || "",
        },
      },
      pop3: {
        host: process.env.POP3_HOST || "mail.mystagedz.com",
        port: parseInt(process.env.POP3_PORT || "995"),
        secure: process.env.POP3_SECURE === "true",
        auth: {
          user: process.env.POP3_USER || "noreply@mystagedz.com",
          pass: process.env.POP3_PASSWORD || "",
        },
      },
    };
  }

  async initialize(): Promise<void> {
    try {
      // Initialize SMTP transporter
      this.transporter = nodemailer.createTransport({
        host: this.config.smtp.host,
        port: this.config.smtp.port,
        secure: this.config.smtp.secure,
        auth: this.config.smtp.auth,
        tls: {
          rejectUnauthorized: false, // For self-signed certificates
        },
      });

      // Verify SMTP connection
      await this.transporter.verify();
      this.logger.info("SMTP connection verified successfully");

      // IMAP functionality can be added later if needed
      this.logger.info("IMAP functionality disabled");
    } catch (error) {
      this.logger.error("Failed to initialize email service:", error);
      throw error;
    }
  }

  async sendEmail(options: {
    to: string | string[];
    subject: string;
    text?: string;
    html?: string;
    attachments?: any[];
  }): Promise<boolean> {
    try {
      if (!this.transporter) {
        await this.initialize();
      }

      const mailOptions = {
        from: `"${process.env.EMAIL_FROM_NAME || "StageHub Platform"}" <${process.env.EMAIL_FROM || "noreply@mystagedz.com"}>`,
        to: Array.isArray(options.to) ? options.to.join(", ") : options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
        attachments: options.attachments,
      };

      const result = await this.transporter!.sendMail(mailOptions);
      this.logger.info("Email sent successfully:", result.messageId);
      return true;
    } catch (error) {
      this.logger.error("Failed to send email:", error);
      return false;
    }
  }

  async sendOTPEmail(
    email: string,
    otp: string,
    firstName: string,
  ): Promise<boolean> {
    const subject = "Code de vérification - StageHub";
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Vérification de compte</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #2563eb; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background: #f9fafb; }
          .otp { background: #2563eb; color: white; font-size: 24px; font-weight: bold; 
                  padding: 15px; text-align: center; margin: 20px 0; border-radius: 8px; }
          .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>StageHub Platform</h1>
            <p>Réinitialisation de mot de passe</p>
          </div>
          <div class="content">
            <p>Bonjour ${firstName},</p>
            <p>Vous avez demandé une réinitialisation de votre mot de passe. Utilisez le code de vérification ci-dessous pour continuer:</p>
            <div class="otp">${otp}</div>
            <p>Ce code expirera dans 6 heures.</p>
            <p>Si vous n'avez pas demandé cette réinitialisation, veuillez ignorer cet email.</p>
          </div>
          <div class="footer">
            <p>&copy; 2024 StageHub Platform. Tous droits réservés.</p>
            <p>Cet email a été envoyé automatiquement. Merci de ne pas répondre.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: email,
      subject,
      html,
      text: `Bonjour ${firstName},\n\nVotre code de vérification est: ${otp}\n\nCe code expirera dans 6 heures.\n\nSi vous n'avez pas demandé cette réinitialisation, veuillez ignorer cet email.\n\nStageHub Platform`,
    });
  }

  async sendDeletionConfirmationEmail(
    email: string,
    firstName: string,
    deletionDate: string,
  ): Promise<boolean> {
    const subject = "Confirmation de suppression de compte - StageHub";
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Confirmation de suppression de compte</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #dc2626; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background: #f9fafb; }
          .warning { background: #fef2f2; border-left: 4px solid #dc2626; padding: 15px; margin: 20px 0; }
          .date { background: #dc2626; color: white; font-size: 18px; font-weight: bold; 
                  padding: 10px; text-align: center; margin: 20px 0; border-radius: 8px; }
          .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>StageHub Platform</h1>
            <p>Suppression de compte</p>
          </div>
          <div class="content">
            <p>Bonjour ${firstName},</p>
            <p>Votre demande de suppression de compte a été approuvée.</p>
            <div class="warning">
              <strong>IMPORTANT:</strong> Votre compte sera définitivement supprimé le:
            </div>
            <div class="date">${new Date(deletionDate).toLocaleDateString("fr-FR")}</div>
            <p>Vous pouvez annuler cette demande avant cette date en contactant notre support.</p>
            <p>Après cette date, toutes vos données seront irrémédiablement supprimées.</p>
            <p>Merci d'avoir utilisé StageHub Platform.</p>
          </div>
          <div class="footer">
            <p>&copy; 2024 StageHub Platform. Tous droits réservés.</p>
            <p>Cet email a été envoyé automatiquement. Pour toute question, contactez support@mystagedz.com</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: email,
      subject,
      html,
      text: `Bonjour ${firstName},\n\nVotre demande de suppression de compte a été approuvée.\n\nVotre compte sera définitivement supprimé le: ${new Date(deletionDate).toLocaleDateString("fr-FR")}\n\nVous pouvez annuler cette demande avant cette date en contactant notre support.\n\nAprès cette date, toutes vos données seront irrémédiablement supprimées.\n\nMerci d'avoir utilisé StageHub Platform.\n\nStageHub Platform`,
    });
  }

  async sendPasswordResetEmail(
    email: string,
    firstName: string,
    resetToken: string,
  ): Promise<boolean> {
    const subject = "Réinitialisation de mot de passe - StageHub";
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Réinitialisation de mot de passe</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #2563eb; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background: #f9fafb; }
          .token { background: #2563eb; color: white; font-size: 24px; font-weight: bold; 
                  padding: 15px; text-align: center; margin: 20px 0; border-radius: 8px; }
          .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>StageHub Platform</h1>
            <p>Réinitialisation de mot de passe</p>
          </div>
          <div class="content">
            <p>Bonjour ${firstName},</p>
            <p>Vous avez demandé une réinitialisation de votre mot de passe. Utilisez le code de réinitialisation ci-dessous:</p>
            <div class="token">${resetToken}</div>
            <p>Ce code expirera dans 1 heure.</p>
            <p>Si vous n'avez pas demandé cette réinitialisation, veuillez ignorer cet email.</p>
          </div>
          <div class="footer">
            <p>&copy; 2024 StageHub Platform. Tous droits réservés.</p>
            <p>Cet email a été envoyé automatiquement. Merci de ne pas répondre.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: email,
      subject,
      html,
      text: `Bonjour ${firstName},\n\nVous avez demandé une réinitialisation de votre mot de passe.\n\nVotre code de réinitialisation est: ${resetToken}\n\nCe code expirera dans 1 heure.\n\nSi vous n'avez pas demandé cette réinitialisation, veuillez ignorer cet email.\n\nStageHub Platform`,
    });
  }

  async sendWelcomeEmail(
    email: string,
    firstName: string,
    username: string,
    temporaryPassword: string,
  ): Promise<boolean> {
    const subject = "Bienvenue sur StageHub Platform";
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Bienvenue sur StageHub</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #2563eb; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background: #f9fafb; }
          .credentials { background: #e0e7ff; padding: 15px; margin: 20px 0; border-radius: 8px; }
          .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>StageHub Platform</h1>
            <p>Bienvenue!</p>
          </div>
          <div class="content">
            <p>Bonjour ${firstName},</p>
            <p>Votre compte a été créé avec succès sur StageHub Platform.</p>
            <div class="credentials">
              <strong>Vos identifiants de connexion:</strong><br>
              Nom d'utilisateur: <strong>${username}</strong><br>
              Mot de passe temporaire: <strong>${temporaryPassword}</strong><br>
              <em>Veuillez changer votre mot de passe lors de votre première connexion.</em>
            </div>
            <p>Connectez-vous dès maintenant pour accéder à votre espace personnel.</p>
          </div>
          <div class="footer">
            <p>&copy; 2024 StageHub Platform. Tous droits réservés.</p>
            <p>Pour toute assistance, contactez support@mystagedz.com</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: email,
      subject,
      html,
      text: `Bonjour ${firstName},\n\nVotre compte a été créé avec succès sur StageHub Platform.\n\nNom d'utilisateur: ${username}\nMot de passe temporaire: ${temporaryPassword}\n\nVeuillez changer votre mot de passe lors de votre première connexion.\n\nConnectez-vous dès maintenant pour accéder à votre espace personnel.\n\nStageHub Platform`,
    });
  }

  async testConnection(): Promise<boolean> {
    try {
      if (!this.transporter) {
        await this.initialize();
      }

      await this.transporter!.verify();
      this.logger.info("Email service connection test successful");
      return true;
    } catch (error) {
      this.logger.error("Email service connection test failed:", error);
      return false;
    }
  }

  async disconnect(): Promise<void> {
    if (this.transporter) {
      this.transporter.close();
      this.transporter = null;
    }

    this.logger.info("Email service disconnected");
  }

  getConfig(): EmailConfig {
    return this.config;
  }
}

export default EmailService;
