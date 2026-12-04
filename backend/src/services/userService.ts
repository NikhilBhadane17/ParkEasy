import { ProviderProfile, PublicUserDTO, RequestContext, SavedVehicle, VehicleType } from '../models/types.ts';
import {
  IBookingRepository,
  IProviderListingRepository,
  IUserRepository,
} from '../repositories/interfaces.ts';
import { toPublicUserDTO } from '../repositories/userRepository.ts';
import { generateId } from '../utils/crypto.ts';
import { NotFoundError } from '../utils/errors.ts';

export class UserService {
  constructor(
    private readonly userRepo: IUserRepository,
    private readonly providerRepo: IProviderListingRepository,
    private readonly bookingRepo: IBookingRepository
  ) {}

  async getMe(ctx: RequestContext): Promise<{ user: PublicUserDTO; providerProfile: ProviderProfile | null }> {
    const user = await this.userRepo.findById(ctx.userId);
    if (!user) throw new NotFoundError('User account not found.');
    const providerProfile =
      user.role === 'provider' && user.providerId
        ? await this.providerRepo.findProviderById(user.providerId)
        : null;
    return { user: toPublicUserDTO(user), providerProfile };
  }

  async updateProfile(ctx: RequestContext, name: string, phone: string): Promise<PublicUserDTO> {
    const updated = await this.userRepo.updateProfile(ctx.userId, name, phone, new Date().toISOString());
    if (!updated) throw new NotFoundError('User account not found.');
    return toPublicUserDTO(updated);
  }

  async listVehicles(ctx: RequestContext): Promise<SavedVehicle[]> {
    return this.bookingRepo.listVehiclesByCustomer(ctx.userId);
  }

  async addVehicle(
    ctx: RequestContext,
    payload: { type: VehicleType; registrationNumber: string; nickname: string }
  ): Promise<SavedVehicle> {
    const vehicle: SavedVehicle = {
      id: generateId('veh'),
      customerId: ctx.userId,
      type: payload.type,
      registrationNumber: payload.registrationNumber.trim().toUpperCase(),
      nickname: payload.nickname,
      createdAt: new Date().toISOString(),
    };
    return this.bookingRepo.createVehicle(vehicle);
  }

  async removeVehicle(ctx: RequestContext, vehicleId: string): Promise<void> {
    const deleted = await this.bookingRepo.deleteVehicleByCustomer(vehicleId, ctx.userId);
    if (!deleted) {
      throw new NotFoundError('Saved vehicle not found.');
    }
  }
}
