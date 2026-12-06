import { Injectable, Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { config } from '../config';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  async sendPin(to: string, pin: string): Promise<void> {
    const { smtp } = config();
    if (!smtp.host) {
      // Sviluppo: senza SMTP il PIN finisce nel log.
      this.logger.warn(`SMTP non configurato. PIN per ${to}: ${pin}`);
      return;
    }
    const transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    });
    await transport.sendMail({
      from: smtp.from,
      to,
      subject: `linetime - PIN di accesso / access PIN: ${pin}`,
      text: `Il tuo PIN di accesso a linetime è: ${pin}\nYour linetime access PIN is: ${pin}\n`,
    });
  }
}
