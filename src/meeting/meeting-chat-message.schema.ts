import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type MeetingChatMessageDocument = HydratedDocument<MeetingChatMessage>;

@Schema({ collection: 'meeting_chat_messages', versionKey: false })
export class MeetingChatMessage {
  @Prop({ required: true })
  roomId!: string;

  @Prop({ required: true })
  senderId!: string;

  @Prop({ required: true })
  senderName!: string;

  @Prop({ required: true, maxlength: 1000 })
  message!: string;

  @Prop({ required: true })
  at!: number;
}

export const MeetingChatMessageSchema =
  SchemaFactory.createForClass(MeetingChatMessage);

MeetingChatMessageSchema.index({ roomId: 1, at: -1 });
