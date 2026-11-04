// src/meeting/meeting.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type MeetingDocument = HydratedDocument<Meeting>;

@Schema({ timestamps: true })
export class Meeting {
  @Prop({ required: true, unique: true, index: true })
  roomId!: string;

  @Prop({ default: 'Untitled meeting' })
  title!: string;

  @Prop({ required: true })
  hostId!: string;

  @Prop({ default: true })
  isActive!: boolean;

  @Prop({ default: 6 })
  maxParticipants!: number;
}

export const MeetingSchema = SchemaFactory.createForClass(Meeting);