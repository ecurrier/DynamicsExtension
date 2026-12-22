import { defineHandlers } from "@/messaging/page";
import { pageHttp, requireModelDrivenApp, runOperation } from "@/page/xrm";
import { pluginRegistrationOperations } from "@/shared/lib";

const operations = () => {
	requireModelDrivenApp();
	return pluginRegistrationOperations(pageHttp());
};

export const pluginRegistrationHandlers = defineHandlers({
	"pluginRegistration.getRegistration": () => runOperation(() => operations().getRegistration()),
	"pluginRegistration.getStep": (request) => runOperation(() => operations().getStep(request)),
	"pluginRegistration.getLayers": (request) => runOperation(() => operations().getLayers(request)),
	"pluginRegistration.setStepState": (change) => runOperation(() => operations().setStepState(change)),
	"pluginRegistration.createStep": (request) => runOperation(() => operations().createStep(request)),
	"pluginRegistration.updateStep": (update) => runOperation(() => operations().updateStep(update)),
	"pluginRegistration.deleteStep": (request) => runOperation(() => operations().deleteStep(request)),
	"pluginRegistration.createSecureConfiguration": (request) => runOperation(() => operations().createSecureConfiguration(request)),
	"pluginRegistration.updateSecureConfiguration": (request) => runOperation(() => operations().updateSecureConfiguration(request)),
	"pluginRegistration.deleteSecureConfiguration": (request) => runOperation(() => operations().deleteSecureConfiguration(request)),
	"pluginRegistration.createImage": (request) => runOperation(() => operations().createImage(request)),
	"pluginRegistration.updateImage": (update) => runOperation(() => operations().updateImage(update)),
	"pluginRegistration.deleteImage": (request) => runOperation(() => operations().deleteImage(request)),
	"pluginRegistration.listMessages": () => runOperation(() => operations().listMessages()),
	"pluginRegistration.listMessagesForTable": (request) => runOperation(() => operations().listMessagesForTable(request)),
	"pluginRegistration.listTablesForMessage": (request) => runOperation(() => operations().listTablesForMessage(request)),
	"pluginRegistration.listSolutions": () => runOperation(() => operations().listSolutions()),
	"pluginRegistration.getStepSolutions": (request) => runOperation(() => operations().getStepSolutions(request)),
	"pluginRegistration.addStepToSolution": (request) => runOperation(() => operations().addStepToSolution(request)),
	"pluginRegistration.registerPackage": (request) => runOperation(() => operations().registerPackage(request)),
	"pluginRegistration.updatePackage": (update) => runOperation(() => operations().updatePackage(update)),
	"pluginRegistration.updateAssembly": (update) => runOperation(() => operations().updateAssembly(update)),
	"pluginRegistration.deletePackage": (request) => runOperation(() => operations().deletePackage(request)),
	"pluginRegistration.deleteAssembly": (request) => runOperation(() => operations().deleteAssembly(request)),
	"pluginRegistration.deletePluginType": (request) => runOperation(() => operations().deletePluginType(request)),
});
