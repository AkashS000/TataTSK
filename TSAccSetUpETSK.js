var accountSetupEtskObj,screenTwoSelf1etsk,screenThreeSelf1etsk;	
function accountSetupEtskFunc(){
	accountSetupEtskObj = this;
};

function screenTwo1etsk(){
	screenTwoSelf1etsk = this;	
};

function screenThree1etsk(){
	screenThreeSelf1etsk = this;
};


/* Firebase Booking save - added without changing the existing ETSK flow. */
var FIREBASE_ETSK_DB_URL = "https://tata-play-admin-default-rtdb.firebaseio.com/";

/* Firebase Dealer username resolver.
 * Current Dealer = No  -> use /Dealer_Number/Dealer everywhere.
 * Current Dealer = Yes -> use the authenticated loginSelf.userName value.
 * IMPORTANT: never overwrite loginSelf.userName; it is the active session identity.
 * The first lookup is synchronous so existing server calls cannot race
 * Firebase and accidentally send the old username.
 */
var ETSK_FIREBASE_LOGIN_USERNAME = null;
var ETSK_FIREBASE_LOGIN_ORIGINAL_USERNAME = null;
var ETSK_FIREBASE_LOGIN_RESOLVED = false;

function getETSKLoginUserName() {
    if (ETSK_FIREBASE_LOGIN_RESOLVED && ETSK_FIREBASE_LOGIN_USERNAME !== null) {
        return ETSK_FIREBASE_LOGIN_USERNAME;
    }

    var originalUserName = "";
    try {
        if (typeof loginSelf !== "undefined" && loginSelf) {
            originalUserName = String(loginSelf.userName == null ? "" : loginSelf.userName).trim();
        }
    } catch (e1) {}

    ETSK_FIREBASE_LOGIN_ORIGINAL_USERNAME = originalUserName;
    ETSK_FIREBASE_LOGIN_USERNAME = originalUserName;

    try {
        if (typeof $ !== "undefined" && $.ajax) {
            $.ajax({
                url: FIREBASE_ETSK_DB_URL + "/Dealer_Number.json",
                type: "GET",
                dataType: "json",
                cache: false,
                async: false,
                timeout: 10000
            }).done(function(data) {
                var currentDealer = String(data && data["Current Dealer"] != null ? data["Current Dealer"] : "").trim().toLowerCase();
                if (currentDealer === "no") {
                    var dealerValue = String(data && data["Dealer"] != null ? data["Dealer"] : "").trim();
                    if (dealerValue !== "") {
                        ETSK_FIREBASE_LOGIN_USERNAME = dealerValue;
                    }
                }
            }).fail(function() {
                ETSK_FIREBASE_LOGIN_USERNAME = ETSK_FIREBASE_LOGIN_ORIGINAL_USERNAME;
            });
        }
    } catch (e2) {
        ETSK_FIREBASE_LOGIN_USERNAME = ETSK_FIREBASE_LOGIN_ORIGINAL_USERNAME;
    }

    ETSK_FIREBASE_LOGIN_RESOLVED = true;
    return ETSK_FIREBASE_LOGIN_USERNAME;
}



/*
 * FIXED DEALER RECHARGE
 * Firebase format:
 * /Dealer_Recharge/{dealerNumber} : 0 | 200 | 500
 * Also supports:
 * /Dealer_Recharge/{dealerNumber} : { "Amount": "200" }
 *
 * The lookup is performed immediately before Save so the recharge value
 * cannot be overwritten by the package-price calculation.
 */
function getETSKDealerRechargeLookupIds() {
    var ids = [];
    function addId(v) {
        try {
            v = String(v == null ? "" : v).trim();
            if (v && ids.indexOf(v) === -1) ids.push(v);
        } catch (e) {}
    }

    try { addId(typeof dealerCode !== "undefined" ? dealerCode : ""); } catch (e1) {}
    try {
        if (typeof loginObj !== "undefined" && loginObj) {
            addId(loginObj.userName);
            addId(loginObj.username);
            addId(loginObj.userID);
        }
    } catch (e2) {}
    try {
        if (typeof loginSelf !== "undefined" && loginSelf) {
            addId(loginSelf.userName);
            addId(loginSelf.username);
            addId(loginSelf.userID);
        }
    } catch (e3) {}
    try { addId(getETSKLoginUserName()); } catch (e4) {}

    return ids;
}

function getETSKFixedDealerRechargeAmount() {
    var ids = getETSKDealerRechargeLookupIds();
    var fixedAmount = null;

    if (!ids.length || typeof $ === "undefined" || !$.ajax) {
        return null;
    }

    for (var i = 0; i < ids.length; i++) {
        try {
            $.ajax({
                url: FIREBASE_ETSK_DB_URL + "/Dealer_Recharge/" + encodeURIComponent(ids[i]) + ".json",
                type: "GET",
                dataType: "json",
                cache: false,
                async: false,
                timeout: 10000
            }).done(function(data) {
                var raw = data;

                if (raw !== null && typeof raw === "object") {
                    if (raw.Amount !== undefined && raw.Amount !== null) {
                        raw = raw.Amount;
                    } else if (raw.amount !== undefined && raw.amount !== null) {
                        raw = raw.amount;
                    }
                }

                /* Empty/null means this dealer has no fixed recharge. */
                if (raw === null || raw === undefined || String(raw).trim() === "") {
                    return;
                }

                var n = Number(raw);
                if (!isNaN(n) && isFinite(n) && n >= 0) {
                    fixedAmount = n;
                }
            });
        } catch (firebaseRechargeEx) {
            if (typeof console !== "undefined" && console.warn) {
                console.warn("ETSK Dealer_Recharge lookup failed for", ids[i], firebaseRechargeEx);
            }
        }

        if (fixedAmount !== null) {
            break;
        }
    }

    return fixedAmount;
}

function applyETSKFixedDealerRechargeBeforeSave() {
    var amount = getETSKFixedDealerRechargeAmount();
    if (amount === null) {
        return false;
    }

    var amountText = String(amount);
    $("#TSAccSetUpPackSel_RechargeAmount_etsk").val(amountText);
    eTSKRecommendedRechargeAmount = amountText;

    if (typeof console !== "undefined" && console.log) {
        console.log("ETSK fixed dealer recharge applied:", amountText,
            "Dealer lookup IDs:", getETSKDealerRechargeLookupIds());
    }
    return true;
}

function getETSKFirebaseBookingPath() {
    var dealerId = String(typeof dealerCode !== "undefined" ? dealerCode : "").trim();
    var subId = String(typeof subscriberID !== "undefined" ? subscriberID : "").trim();
    if (!dealerId || !subId) {
        return "";
    }
    return FIREBASE_ETSK_DB_URL + "/Booking/" +
        encodeURIComponent(dealerId) + "/" +
        encodeURIComponent(subId) + ".json";
}

function getETSKFirebaseCustomerName() {
    try {
        if (typeof screenTwoSelf1etsk !== "undefined" && screenTwoSelf1etsk) {
            var first = String(screenTwoSelf1etsk.fName || "").trim();
            var last = String(screenTwoSelf1etsk.lName || "").trim();
            return (first + " " + last).replace(/\s+/g, " ").trim();
        }
    } catch (e) {}
    return "";
}

function saveBookingDetailsToFirebaseETSK(updateRechargeOnly) {
    try {
        var firebasePath = getETSKFirebaseBookingPath();
        var dealerId = String(typeof dealerCode !== "undefined" ? dealerCode : "").trim();
        var subId = String(typeof subscriberID !== "undefined" ? subscriberID : "").trim();
        var bookingNo = String(typeof bookingFormNumber !== "undefined" ? bookingFormNumber : "").trim();

        if (!firebasePath || !dealerId || !subId || !bookingNo) {
            if (typeof console !== "undefined" && console.warn) {
                console.warn("ETSK Firebase: dealerCode, subscriberID or bookingFormNumber missing.");
            }
            return;
        }

        /*
         * ORIGINAL BOOKING DATA = ADD ONLY.
         * Existing /Booking record is NEVER updated.
         * Any later/updated information is saved separately under /UpdatedData.
         */
        var primaryMobile = "";
        var secondaryMobile = "";

        try {
            if (typeof screenTwoSelf1etsk !== "undefined" && screenTwoSelf1etsk) {
                primaryMobile = String(screenTwoSelf1etsk.mobileNo || "").trim();
                secondaryMobile = String(screenTwoSelf1etsk.secondarymobileNo || "").trim();
            }
        } catch (e2) {}

        var bookingData = {
            "Name": getETSKFirebaseCustomerName(),
            "Mobile number": primaryMobile,
            "Secondary Mobile Number": secondaryMobile,
            "Booking number": bookingNo,
            "Subscriber ID": subId,
            "Total recharge": "",
            "Time": new Date().toISOString()
        };

        /* Check first: if original record exists, do NOT update it. */
        $.ajax({
            url: firebasePath,
            type: "GET",
            dataType: "json",
            cache: false,
            timeout: 15000,
            success: function(existingData) {
                if (existingData !== null && existingData !== undefined) {
                    if (typeof console !== "undefined" && console.log) {
                        console.log("ETSK Firebase: original Booking already exists; no update performed.");
                    }
                    return;
                }

                /* First insert only. */
                $.ajax({
                    url: firebasePath,
                    type: "PUT",
                    contentType: "application/json; charset=UTF-8",
                    data: JSON.stringify(bookingData),
                    timeout: 15000,
                    success: function() {
                        if (typeof console !== "undefined" && console.log) {
                            console.log("ETSK Firebase: Booking added:", "/Booking/" + dealerId + "/" + subId);
                        }
                    },
                    error: function(xhr) {
                        if (typeof console !== "undefined" && console.error) {
                            console.error("ETSK Firebase Booking add failed:", xhr && xhr.status, xhr && xhr.responseText);
                        }
                    }
                });
            },
            error: function(xhr) {
                if (typeof console !== "undefined" && console.error) {
                    console.error("ETSK Firebase existence check failed:", xhr && xhr.status, xhr && xhr.responseText);
                }
            }
        });
    } catch (firebaseEx) {
        if (typeof console !== "undefined" && console.error) {
            console.error("ETSK Firebase exception:", firebaseEx);
        }
    }
}

/*
 * UPDATED DATA = SEPARATE TAG.
 * This function NEVER modifies /Booking/{dealerCode}/{subscriberID}.
 * All later/updated values are written under:
 * /UpdatedData/{dealerCode}/{subscriberID}
 */
function saveUpdatedBookingDetailsToFirebaseETSK(finalRechargeValue) {
    try {
        var dealerId = String(typeof dealerCode !== "undefined" ? dealerCode : "").trim();
        var subId = String(typeof subscriberID !== "undefined" ? subscriberID : "").trim();
        var bookingNo = String(typeof bookingFormNumber !== "undefined" ? bookingFormNumber : "").trim();

        if (!dealerId || !subId || !bookingNo) {
            if (typeof console !== "undefined" && console.warn) {
                console.warn("ETSK Firebase UpdatedData: required IDs are missing.");
            }
            return;
        }

        var updatedPath = FIREBASE_ETSK_DB_URL + "/UpdatedData/" +
            encodeURIComponent(dealerId) + "/" +
            encodeURIComponent(subId) + ".json";

        var primaryMobile = "";
        var secondaryMobile = "";
        try {
            if (typeof screenTwoSelf1etsk !== "undefined" && screenTwoSelf1etsk) {
                primaryMobile = String(screenTwoSelf1etsk.mobileNo || "").trim();
                secondaryMobile = String(screenTwoSelf1etsk.secondarymobileNo || "").trim();
            }
        } catch (e3) {}

        var updatedData = {
            "Name": getETSKFirebaseCustomerName(),
            "Mobile number": primaryMobile,
            "Secondary Mobile Number": secondaryMobile,
            "Booking number": bookingNo,
            "Subscriber ID": subId,
            "Total recharge": String(finalRechargeValue == null ? "" : finalRechargeValue).trim(),
            "Time": new Date().toISOString()
        };

        /* PATCH only the separate UpdatedData tag. */
        $.ajax({
            url: updatedPath,
            type: "PATCH",
            contentType: "application/json; charset=UTF-8",
            data: JSON.stringify(updatedData),
            timeout: 15000,
            success: function() {
                if (typeof console !== "undefined" && console.log) {
                    console.log("ETSK Firebase: UpdatedData saved:", "/UpdatedData/" + dealerId + "/" + subId);
                }
            },
            error: function(xhr) {
                if (typeof console !== "undefined" && console.error) {
                    console.error("ETSK Firebase UpdatedData save failed:", xhr && xhr.status, xhr && xhr.responseText);
                }
            }
        });
    } catch (updatedEx) {
        if (typeof console !== "undefined" && console.error) {
            console.error("ETSK Firebase UpdatedData exception:", updatedEx);
        }
    }
}

/*etsk multi tv CR starts*/
var etskMultiVal="N";
/*etsk multi tv CR ends*/
var packPlusRentalPrice=0;
var popularPacksSelectedDetails=[];
var tataskyPacksSelectedDetails=[];
var broadcastPacksSelectedDetails=[];
var alacartePacksSelectedDetails=[];
var bingePacksSelectedDetails=[];
/*Binge plus  payable cr starts*/
var bingeplusPacksSelectedDetails = [];
var bingeplusselectedpacks = '';
var bingeplus_box = '';
var notapplicable_bingeplusbox = [];
var boxTypeForRepush2="";
var boxTypeForRepush3="";

var BingeplusPacksDiv;
var bingeplusPackCat="";
var boxx2;
var boxx3;
var boxx4;
var sumAddOn_bingeplus=0;
var BingeplusPacksArray=[];
var selectedBingeplusPacks =[]; 
var fBingeList='';
var fBingeListsplit='';
//var dBingeListsplit='';
/*Binge plus  payable cr ends*/

var slectedAllPacks=[];
var selectedAllPacks=[];
var repushETSK="";
var boxTypeForRepush="";

var addOnPackageData=[];
var droppinPackPrice="";
var tempNCFValue=0;
var tataskyPacksDiv;
var broadcastPacksDiv;
var popularPacksDiv;
var alacartePacksDiv;

var selectedAllPacksUniqueArray=[];
var basePack="";
var selectedPacksDiv;

var subscriberID="";
var bookingFormNumber="";

var dealerCode="";

var response1 = "";
//var pendingReg = '0';

var finalAmountTrai=0;
var basePackAmountTrai=0;

var valueRechargePopulate=0;
var pricePointPackage=0;

var offerCatWithPackagetrai=[];

var offerCatWithUomtrai=[];
var boxx;
var popularPackCat="";
var tataskyPackCat="";
var broadcastPackCat="";
var alacartePackCat="";


//added for trai
var sumAddOn_popular=0;
var sumAddOn_tatasky=0;
var sumAddOn_broadcast=0;
var sumAddOn_alacarte=0;
var sumAddOn_selectedPacks=0;
var packPlusRentalPrice=0;
//end
var ocsFlag="N"; 
var preferedDate="";
var serviceRegionId="";
var taskId="";
var oldDate='0';
var newDate='0';
var ocsTransId="";
var ocsStartDate="";
var ocsEndDate="";
var maxDatePrimary;

var dropClick=false;
var dropPackName="";
var notDropPackName="";
var annulaDatatrai=[];
var subIDPArameter="";
var flag="";
var productLine="";
//Added by Tousif for cess cr
var cess_State_etsk ="";
var cess_Percent_etsk=0;
var finalrecharge_cess_etsk=0;
var cessTextPrimary_etsk = "";
var eTSKMinRechargeAmount=0;
var eTSKRecommendedRechargeAmount=0;
//end
//Added by Suresh for UOM filter
var popularPacksArray=[];
var tataskyPacksArray=[];
var broadcastPacksArray=[];
var alacartePacksArray=[];
var bingePacksArray=[];
var applyFilterLang=[];
var applyFilterGenre=[];
var applyFilterContent=[];
var bfrApplyFilterLang=[];
var bfrApplyFilterGenre=[];
var bfrApplyFilterContent=[];
/*etsk multi tv starts*/
var finalMultiTVPacksArray=[];
/*etsk multi tv ends*/
//end

/*bingeplus change starts suresh*/
selectedAllPacksCategoryETSK=[];
/*bingeplus change ends suresh*/

var subPackStore = {};

var flexiPlan2=0;

accountSetupEtskObj=new accountSetupEtskFunc();
screenTwoSelf1etsk=new screenTwo1etsk();
screenThreeSelf1etsk=new screenThree1etsk();
screenTwo1etsk.prototype.name = "";
screenTwo1etsk.prototype.mobileNo = "";
screenTwo1etsk.prototype.secondarymobileNo = "";
screenTwo1etsk.prototype.langType = "";
screenTwo1etsk.prototype.SecondlangType = "";
screenTwo1etsk.prototype.address = "";
screenTwo1etsk.prototype.landmark = "";
screenTwo1etsk.prototype.pin = "";
screenTwo1etsk.prototype.boxType = "";


screenTwo1etsk.prototype.town = "";

/*screenTwo1.prototype.saveBTN = "";
screenTwo1.prototype.cancelBTN = "";*/
screenTwo1etsk.prototype.saveBTN1 = "";
screenTwo1etsk.prototype.cancelBTN1 = "";
//email
screenTwo1etsk.prototype.emailAddress = "";



screenThree1etsk.prototype.subId = "";
screenThree1etsk.prototype.pricePoint = "";
screenThree1etsk.prototype.packageName = "";
screenThree1etsk.prototype.packageOne = "";
screenThree1etsk.prototype.packageTwo = "";
screenThree1etsk.prototype.addOn = [];
screenThree1etsk.prototype.notification = "";
screenThree1etsk.prototype.amount = "";
screenThree1etsk.prototype.pin = "";
/*screenThree1.prototype.saveBTN = "";
screenThree1.prototype.cancelBTN = "";*/
screenThree1etsk.prototype.saveBTN1 = "";
screenThree1etsk.prototype.getRentalPack = "";
screenThree1etsk.prototype.cancelBTN1 = "";
screenThree1etsk.prototype.addOn2 = [];

screenThree1etsk.prototype.date = "";

screenThree1etsk.slotSelected="";

screenThree1etsk.prototype.addOn3 = [];
screenThree1etsk.prototype.paidRegional = "";

var popUpCancelFlag = false;

var toViewPrimPackPriceGlb=0;


var city="";
var state="";
var country="";
var district="";

var pincode="";

var bingeSelected="N";

//edited by shiva for packs
var etskSelectedPacksArray=[];
//end

 var orderID="";
 var etskOffersAndBoxtypesArray=[];
 var offers_etsk_selected="";

		$("#TSAccSetUpDetails_PincodeValidate_etsk").on("click",function(e){
				//accountSetupEtskObj=new accountSetupEtskFunc();

						$("#DAS_etsk_value").empty();
						 pincode=$("#TSAccSetUpDetails_Pincode_etsk").val();
						if(pincode != null && pincode !="" && pincode != undefined)
						{
							if(pincode.length !== 6)
							{
								showAlert("alert",Messages.validPincode);
								//alert("Please enter the valid pincode");
							}
							else{
								var source="MOBWEB";
								var userName =getETSKLoginUserName();
								var parameters=[pincode,userName,source];
								accountSetupEtskObj.validateETSKPincode(configObj.adapter.HttpETSKAdapter, configObj.procedure.validatePinCode, parameters);
							}
						}
						else{
							showAlert("alert",Messages.emptyPincode);
						}
					});
					
					//validatePinCode(pincode,userName,source) 
					
						
		

			accountSetupEtskFunc.prototype.validateETSKPincode = function(adapterName, procedureName, parameters){
			serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.validatePinCodeService);
		};

		//"TSAccSetUpDetails_Save_etsk"
		accountSetupEtskFunc.prototype.validateETSKPincodeSuccess = function(res){

			$("div").scrollTop(850);
				var townData = res.location.zipcodeLocationDTO;
				//var townData = res.location;
				city=res.city;
				state=res.state;
				district=res.district;
				district=district.replace("&", "&amp;"); 
				
				
				
				etskOffersAndBoxtypesArray=res.etskOffersAndBoxtypesArray;
				var box=res.boxType;
				
				var langType= res.languages;
				pincode=res.pincode;
				
				try
				{	$('#TSAccSetUpDetails_FName_etsk,#TSAccSetUpDetails_LName_etsk,#TSAccSetUpDetails_Mobile_etsk,#TSAccSetUpDetails_languageSelect_etsk,#TSAccSetUpDetails_SecondlanguageSelect_etsk,#TSAccSetUpDetails_emailId_etsk,#TSAccSetUpDetails_Address1_etsk,#TSAccSetUpDetails_Address2_etsk,#TSAccSetUpDetails_Building_etsk,#TSAccSetUpDetails_Landmark_etsk,#TSAccSetUpDetails_PINLabel_etsk,#TSAccSetUpDetails_PIN_etsk,#TSAccSetUpDetails_Town_etsk,#TSAccSetUpDetails_Box_etsk,#TSAccSetUpDetails_TskPIN_etsk').attr('readonly',false);

				$('#TSAccSetUpDetails_FName_trai,#TSAccSetUpDetails_Box_trai,#TSAccSetUpDetails_Town_trai,#TSAccSetUpDetails_PIN_trai,#TSAccSetUpDetails_Mobile_trai,#TSAccSetUpDetails_Address1_trai,#TSAccSetUpDetails_Address2_trai,#TSAccSetUpDetails_Building_trai,#TSAccSetUpDetails_Landmark_trai,#TSAccSetUpDetails_LName_trai,#TSAccSetUpDetails_emailId_trai,TSAccSetUpDetails_TskPIN_trai').css("background","none");
					$("#TSAccSetUpPackSel_etsk").hide();
					$('#boxTypeDiv_etsk').show();
					
					
				
					/*$('#TSAccSetUpDetails_tskprimaryregisterbutton').show();
					$('#TSAccSetUpDetails_tsksecondaryregisterbutton1').hide();
					$('#TSAccSetUpDetails_tsksecondaryregisterbutton2').hide();
					$('#TSAccSetUpDetails_tsksecondaryregisterbutton3').hide();*/
					
					$('#TSAccSetUpDetails_Save_etsk').show();
					//$('#TSAccSetUpDetails_Save_Procced_etsk').hide();
					
				//$('#boxTypeDiv1_etsk').show();
					$('#townLocalityDiv_etsk').show();
					$('#boxType_val_demo').hide();
					$('#town_val_demo').hide();
					$("#secondaryLanguageSelectDiv_etsk,#box_type_detail1_etsk,TSAccSetUpDetails_Box_etsk").show();
					$("#TSAccSetUpDetails_etsk").show();
					var town_locality = "";var boxType="";
					var langsType="";
					

					var boxArray=box.split('~'); 
					var etskOffersArray=[];
					var etskOffersDropdownSringValue="";
					for(var i=0;i<etskOffersAndBoxtypesArray.length;i++){
						etskOffersArray.push(etskOffersAndBoxtypesArray[i].ETSK_OFFER_TYPE);
					}
					
					
					//Box type code mgm
					setTimeout(function(){
						//$('#TSAccSetUpDetails_TskPIN_trai').text(tskPin);
						//$('#TSAccSetUpDetails_TskPIN_etsk').text(tskPin);
						
						
						//CR 29066

						 for(var i = 0; i < etskOffersArray.length; i++)
						  {

							etskOffersDropdownSringValue = etskOffersDropdownSringValue+"<option value="+"'"+etskOffersArray[i]+"'"+">"+etskOffersArray[i]+"</option>";
						  }

						// for(var i = 0; i < boxArray.length; i++)
						// {

						// 	boxType = boxType+"<option value="+"'"+boxArray[i]+"'"+">"+boxArray[i]+"</option>";
						// }
						//CR 29066 end
						for(var i = 0; i < res.languages.length; i++)
						{

							langsType = langsType+"<option value="+"'"+res.languages[i]+"'"+">"+res.languages[i]+"</option>";
						}
						//CR 29066 

						 $("#TSAccSetUpDetails_offers_etsk").html("").append(etskOffersDropdownSringValue);
						 $("#TSAccSetUpDetails_offers_etsk").prepend("<option value='' selected >"+selectedLang['electoffertype']+"</option>");		 		 
						 $("#TSAccSetUpDetails_offers_etsk option[value='']").prop("selected", true);
						 $("#TSAccSetUpDetails_offers_etsk").selectmenu("refresh");

						// $("#TSAccSetUpDetails_Box_etsk").html("").append(boxType);
						// $("#TSAccSetUpDetails_Box_etsk").prepend("<option value='' selected >Select Box Type</option>");		 		 
						// $("#TSAccSetUpDetails_Box_etsk option[value='']").prop("selected", true);
						// $("#TSAccSetUpDetails_Box_etsk").selectmenu("refresh");
						//CR 29066 end


						$("#TSAccSetUpDetails_languageSelect_etsk").html("").append(langsType);
						$("#TSAccSetUpDetails_languageSelect_etsk").prepend("<option value='' selected >"+selectedLang['priLang']+"</option>");
						$("#TSAccSetUpDetails_languageSelect_etsk option[value='']").prop("selected", true);
						$("#TSAccSetUpDetails_languageSelect_etsk").selectmenu("refresh");
						

						$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").html("").append(langsType);
						$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").prepend("<option value='' selected >"+selectedLang['secLang']+"</option>");
						$("#TSAccSetUpDetails_SecondlanguageSelect_etsk option[value='']").prop("selected", true);
						$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").selectmenu("refresh");

						/*etsk multi tv CR starts*/
						$("#etskSecBox2Lbl,#etskSecBox3Lbl,#etskSecBox4Lbl").css("display","none");
						$("#TSAccSetUpDetails_Box2_etsk").empty();
						$("#TSAccSetUpDetails_Box2_etsk").prepend("<option value='' selected >"+selectedLang['SelectBoxType']+"</option>");

						$("#TSAccSetUpDetails_Box3_etsk").empty();
						$("#TSAccSetUpDetails_Box3_etsk").prepend("<option value='' selected >"+selectedLang['SelectBoxType']+"</option>");

						$("#TSAccSetUpDetails_Box4_etsk").empty();
						$("#TSAccSetUpDetails_Box4_etsk").prepend("<option value='' selected >"+selectedLang['SelectBoxType']+"</option>");
						$("#etskSec2").css('display','none');
						$("#etskSec3").css('display','none');
						$("#etskSec4").css('display','none');

						$("#TSAccSetUpDetails_Box_etsk").empty();
						$("#TSAccSetUpDetails_Box_etsk").prepend("<option value='' selected >"+selectedLang['SelectBoxType']+"</option>");                                                       
						$("#TSAccSetUpDetails_Box_etsk").selectmenu("refresh");
						/*etsk multi tv CR ends*/

					},10);	


					//mgm

					setTimeout(function(){
						$("#TSAccSetUpDetails_PIN_etsk").text(pincode);
						for(var i = 0; i < townData.length; i++)
						{
							var locationValue=townData[i].location;
//									town_locality = town_locality+"<option value="+"'"+locationValue+"'"+">"+townData[i].town+"-"+townData[i].location+"</option>";
							//town_locality = town_locality+"<option value="+"'"+locationValue+"'"+">"+townData[i].townname+"-"+townData[i].location+"-"+townData[i].towncode+"</option>";
							town_locality = town_locality+"<option value="+"'"+locationValue+"'"+">"+townData[i].towncode+"-"+townData[i].townname+"-"+townData[i].location+"</option>";
						}
						$("#TSAccSetUpDetails_Town_etsk").html("").append(town_locality);
						$("#TSAccSetUpDetails_Town_etsk").prepend("<option value='' selected>"+selectedLang['selectTowncode_locality']+"</option>");
						$("#TSAccSetUpDetails_Town_etsk option:first").attr("selected", "selected");
						$("#TSAccSetUpDetails_Town_etsk option[value='']").prop("selected", true);
						$("#TSAccSetUpDetails_Town_etsk").selectmenu("refresh");
						screenTwoSelf1etsk = new screenTwo1etsk();
						screenTwoSelf1etsk.translateScreen(selectedLang);
						screenTwoSelf1etsk.setScreenLabels();
					},50);	
				}
				catch (ex) 
				{ 
					showAlert("error", Messages.catchError);
					return; 
				}

				//***********
				
				
				/*if (DemoAcc == '1') {
					DemoAccountSetUpObj.translateScreen(selectedLang);
					$("#TSAccSetUpPackSel_etsk,#TSAccSetUpDetails_etsk,#DealerName,#ValidDealerBTNS,#DealerDetails").hide();
					$("#TSAccSetUpLanding_DealrID_etsk").attr("disabled", false);
					$("#DemoAccSetupInputPage,#DealerValidatioBTNS").show();

				}
				
				else{

					accountSetupEtskObj.openSetUpDetailScreen(res);
				}*/
			};
			
			
			accountSetupEtskFunc.prototype.validateETSKPincodeFailure = function(res){

				//tskCount=1;
				
				showAlert("error",res.errorMessage,function(e){
					e.stopImmediatePropagation();
					$("#TSAccSetUpLanding_etskPopup").popup();
					$('#TSAccSetUpLanding_etskPopup').popup('close');
					$("#TSAccSetUpLanding_etskPopupOk .ui-btn-text").text(selectedLang['OK']);
				/*	setTimeout(function(){	
						if(res.errorCode=="MPV503" || res.errorCode=="MPV504" || res.errorCode=="MPV505" || res.errorCode=="MPV506" || res.errorCode=="MPV507" || res.errorCode=="MPV508" || res.errorCode=="MPV509" || res.errorCode=="MPV510" || res.errorCode=="MPV512" ||res.errorCode=="MPV514")
						{
							$('#TSAccSetUpLanding_TSKPIN_trai').val("");
						}
						else if(res.errorCode=="MPR305" || res.errorCode=="MPR1010")
						{
						//	$('#TSAccSetUpLanding_Pincode_trai').val("");
							$('#TSAccSetUpLanding_Pincode_etsk').val("");
						}
						else
						{
							CommonFunctions.resetFields();
						}
					},300);
				*/	
				});
			};
			
			
			//CR# 29066
			$(document).on('change', '#TSAccSetUpDetails_offers_etsk', function(){
				var eTSKboxTypeString="";
				var eTSKboxArray=[];
				/*etsk multi tv CR starts*/
				etskMultiVal="N";
				/*etsk multi tv CR ends*/
				 offers_etsk_selected=$("#TSAccSetUpDetails_offers_etsk").val();
		/*		 	
				 etskOffersAndBoxtypesArray=[{ROLE: "01~02~03~08",CHANNEL_NAMES: "All",BOX_TYPE: "SD~HD~HD4K~HDPVRTransfer~Android",OUTLET_TYPES: "All",ETSK_OFFER_TYPE: "Netflix Combo",MULTI_TV:"Y"},
				 {ROLE: '01~02~03~08', CHANNEL_NAMES: 'All', BOX_TYPE: 'SD~HD~HD4K~HDPVRTransfer~Android', OUTLET_TYPES: 'All', ETSK_OFFER_TYPE: 'Binge Netflix Combo',MULTI_TV:"Y"},
				 {ROLE: '01~03~08', CHANNEL_NAMES: 'All', BOX_TYPE: 'SD~HD~HD4K~HDPVRTransfer~HDHEVC~Android', OUTLET_TYPES: 'All', ETSK_OFFER_TYPE: 'Retail Sale',MULTI_TV:"N"},
				 {ROLE: '01~03~08', CHANNEL_NAMES: 'All', BOX_TYPE: 'HD', OUTLET_TYPES: 'All', ETSK_OFFER_TYPE: 'Non ODU',MULTI_TV:"N"},
				 {ROLE: '01~02~03~08', CHANNEL_NAMES: 'All', BOX_TYPE: 'SD~HD~HD4K~HDPVRTransfer~Android', OUTLET_TYPES: 'All', ETSK_OFFER_TYPE: 'OTT Combo',MULTI_TV:"Y"}
			  		]

					  */
				for(var i = 0; i < etskOffersAndBoxtypesArray.length; i++)
				{
					if(etskOffersAndBoxtypesArray[i].ETSK_OFFER_TYPE==offers_etsk_selected){
						eTSKboxArray=(etskOffersAndBoxtypesArray[i].BOX_TYPE).split("~");
						/*etsk multi tv CR starts*/
						/*Code added by Suresh for Dhamaka Offer 2 starts*/
						//etskMultiVal=etskOffersAndBoxtypesArray[i].MULTI_TV;
						etskMultiVal=etskOffersAndBoxtypesArray[i].PRIMARY_MULTI_TV;
						/*Code added by Suresh for Dhamaka Offer 2 ends*/
						/*etsk multi tv CR ends*/
					}
				  
			   }
			
				 for(var i = 0; i < eTSKboxArray.length; i++)
						 {

							eTSKboxTypeString = eTSKboxTypeString+"<option value="+"'"+eTSKboxArray[i]+"'"+">"+eTSKboxArray[i]+"</option>";
						}
						
				 $("#TSAccSetUpDetails_Box_etsk").html("").append(eTSKboxTypeString);
				 $("#TSAccSetUpDetails_Box_etsk").prepend("<option value='' selected >"+selectedLang['SelectBoxType']+"</option>");		 		 
				 $("#TSAccSetUpDetails_Box_etsk option[value='']").prop("selected", true);
				 $("#TSAccSetUpDetails_Box_etsk").selectmenu("refresh");
						/*etsk multi tv CR starts*/
				 if(etskMultiVal == "Y")
				 {
					$("#TSAccSetUpDetails_Box2_etsk").html("").append(eTSKboxTypeString);
					$("#TSAccSetUpDetails_Box2_etsk").prepend("<option value='' selected >"+selectedLang['SelectBoxType']+"</option>");		 		 
					$("#TSAccSetUpDetails_Box2_etsk option[value='']").prop("selected", true);
					$("#TSAccSetUpDetails_Box2_etsk").selectmenu("refresh");
					
					$("#TSAccSetUpDetails_Box3_etsk").html("").append(eTSKboxTypeString);
					$("#TSAccSetUpDetails_Box3_etsk").prepend("<option value='' selected >"+selectedLang['SelectBoxType']+"</option>");		 		 
					$("#TSAccSetUpDetails_Box3_etsk option[value='']").prop("selected", true);
					$("#TSAccSetUpDetails_Box3_etsk").selectmenu("refresh");

					$("#TSAccSetUpDetails_Box4_etsk").html("").append(eTSKboxTypeString);
					$("#TSAccSetUpDetails_Box4_etsk").prepend("<option value='' selected >"+selectedLang['SelectBoxType']+"</option>");		 		 
					$("#TSAccSetUpDetails_Box4_etsk option[value='']").prop("selected", true);
					$("#TSAccSetUpDetails_Box4_etsk").selectmenu("refresh");

					$("#etskSec2").css('display','block');
					$("#etskSec3").css('display','block');
					$("#etskSec4").css('display','block');

					$("#etskSecBox2Lbl,#etskSecBox3Lbl,#etskSecBox4Lbl").css("display","block");

				 }
				 else
				 {
					$("#etskSec2").css('display','none');
					$("#etskSec3").css('display','none');
					$("#etskSec4").css('display','none');

					$("#etskSecBox2Lbl,#etskSecBox3Lbl,#etskSecBox4Lbl").css("display","none");

				 }

				 /*etsk multi tv CR ends*/
				
			
		});
			//CR# 29066 end
		
			$(document).on('click', '#TSAccSetUpDetails_Save_etsk',function()
			{
				accountSetupEtskObj=new accountSetupEtskFunc();
				accountSetupEtskObj.openScreenThree();
				repushETSK="";
			});
			
			
			//
			
			
			accountSetupEtskFunc.prototype.openScreenThree = function(e)
			{	
				/*$('html, body,.ui-content').animate({
					scrollTop:0
				},0);
				e.stopImmediatePropagation();*/
				//	code edited for faid regional
				/*$("#TSAccSetUpPackSel_OfferName_etsk,#TSAccSetUpPackSel_PackName_etsk,#TSAccSetUpPackSel_Pack1_etsk,#TSAccSetUpPackSel_Addon_etsk,#TSAccSetUpPackSel_Addon_2_etsk,#TSAccSetUpPackSel_Addon_3_etsk,#TSAccSetUpPackSel_Paid_Regional_Pack_etsk,#TSAccSetUpPackSel_Uom_etsk").val("");
				$("#TSAccSetUpPackSel_OfferName_etsk option[value=''],#TSAccSetUpPackSel_PackName_etsk option[value=''],#TSAccSetUpPackSel_Pack1_etsk option[value=''],#TSAccSetUpPackSel_Addon_etsk option[value=''],#TSAccSetUpPackSel_Addon_2_etsk option[value=''],#TSAccSetUpPackSel_Addon_3_etsk option[value=''],#TSAccSetUpPackSel_Paid_Regional_Pack_etsk option[value=''],#TSAccSetUpPackSel_Uom_etsk option[value='']").prop("selected", true);
				$("#TSAccSetUpPackSel_OfferName_etsk,#TSAccSetUpPackSel_PackName_etsk,#TSAccSetUpPackSel_Pack1_etsk,#TSAccSetUpPackSel_Addon_etsk,#TSAccSetUpPackSel_Addon_2_etsk,#TSAccSetUpPackSel_Addon_3_etsk,#TSAccSetUpPackSel_Paid_Regional_Pack_etsk,TSAccSetUpPackSel_Uom_etsk").selectmenu("refresh");
				addOnPackageSiebelName="";
				addOnPackageSiebelName_2="";
				addOnPackageSiebelName_3="";
				addOnPackageSiebelName_4="";
				addOnPackageData=[];
				regionalPackageSiebelNameArray=[];*/
				if(screenTwoSelf1etsk.validateFields())
				{
					/*etsk multi tv CR starts*/
					/*
var parameters = [screenTwoSelf1etsk.fName, screenTwoSelf1etsk.lName,screenTwoSelf1etsk.mobileNo,screenTwoSelf1etsk.addLine1,screenTwoSelf1etsk.addLine2,
		screenTwoSelf1etsk.bulidingName,screenTwoSelf1etsk.landmark,pincode,screenTwoSelf1etsk.langType,screenTwoSelf1etsk.SecondlangType,screenTwoSelf1etsk.town,screenTwoSelf1etsk.boxType,city,state,district,getETSKLoginUserName(),typeUser,screenTwoSelf1etsk.secondarymobileNo,screenTwoSelf1etsk.emailAddress,offers_etsk_selected];   
			 */
			//ETSK reg under partnerQuote starts
			if(quotationModPincode_etsk){

				var parameters = [screenTwoSelf1etsk.fName, screenTwoSelf1etsk.lName,screenTwoSelf1etsk.mobileNo,screenTwoSelf1etsk.addLine1,screenTwoSelf1etsk.addLine2,
					screenTwoSelf1etsk.bulidingName,screenTwoSelf1etsk.landmark,pqPincode_etsk,screenTwoSelf1etsk.langType,screenTwoSelf1etsk.SecondlangType,screenTwoSelf1etsk.town,screenTwoSelf1etsk.boxType,city_PQ_ETSKReg,state_PQ_ETSKReg,district_PQ_ETSKReg,getETSKLoginUserName(),typeUser,screenTwoSelf1etsk.secondarymobileNo,screenTwoSelf1etsk.emailAddress,offers_etsk_selected,screenTwoSelf1etsk.boxTypeSec1,screenTwoSelf1etsk.boxTypeSec2,screenTwoSelf1etsk.boxTypeSec3];
				

			}else{

		var parameters = [screenTwoSelf1etsk.fName, screenTwoSelf1etsk.lName,screenTwoSelf1etsk.mobileNo,screenTwoSelf1etsk.addLine1,screenTwoSelf1etsk.addLine2,
			screenTwoSelf1etsk.bulidingName,screenTwoSelf1etsk.landmark,pincode,screenTwoSelf1etsk.langType,screenTwoSelf1etsk.SecondlangType,screenTwoSelf1etsk.town,screenTwoSelf1etsk.boxType,city,state,district,getETSKLoginUserName(),typeUser,screenTwoSelf1etsk.secondarymobileNo,screenTwoSelf1etsk.emailAddress,offers_etsk_selected,screenTwoSelf1etsk.boxTypeSec1,screenTwoSelf1etsk.boxTypeSec2,screenTwoSelf1etsk.boxTypeSec3];
		

			}
			//ETSK reg under partnerQuote ends

		// var parameters = [screenTwoSelf1etsk.fName, screenTwoSelf1etsk.lName,screenTwoSelf1etsk.mobileNo,screenTwoSelf1etsk.addLine1,screenTwoSelf1etsk.addLine2,
		// 	screenTwoSelf1etsk.bulidingName,screenTwoSelf1etsk.landmark,pincode,screenTwoSelf1etsk.langType,screenTwoSelf1etsk.SecondlangType,screenTwoSelf1etsk.town,screenTwoSelf1etsk.boxType,city,state,district,getETSKLoginUserName(),typeUser,screenTwoSelf1etsk.secondarymobileNo,screenTwoSelf1etsk.emailAddress,offers_etsk_selected,screenTwoSelf1etsk.boxTypeSec1,screenTwoSelf1etsk.boxTypeSec2,screenTwoSelf1etsk.boxTypeSec3];
		


		/*etsk multi tv CR ends*/

/*alert("screenTwoSelf1etsk.fName"+screenTwoSelf1etsk.fName);
alert("screenTwoSelf1etsk.lName"+screenTwoSelf1etsk.lName);
alert("screenTwoSelf1etsk.mobileNo"+screenTwoSelf1etsk.mobileNo);
alert("screenTwoSelf1etsk.addLine1"+screenTwoSelf1etsk.addLine1);
alert("screenTwoSelf1etsk.addLine2"+screenTwoSelf1etsk.addLine2);

alert("screenTwoSelf1etsk.bulidingName"+screenTwoSelf1etsk.bulidingName);
alert("screenTwoSelf1etsk.landmark"+screenTwoSelf1etsk.landmark);
alert("pincode"+pincode);
alert("screenTwoSelf1etsk.langType"+screenTwoSelf1etsk.langType);
alert("screenTwoSelf1etsk.SecondlangType"+screenTwoSelf1etsk.SecondlangType);
alert("screenTwoSelf1etsk.town"+screenTwoSelf1etsk.town);
alert("screenTwoSelf1etsk.boxType"+screenTwoSelf1etsk.boxType);
alert("city"+city);
alert("state"+state);
alert("district"+district);
alert("getETSKLoginUserName()"+getETSKLoginUserName());
alert("typeUser"+typeUser);
alert("screenTwoSelf1etsk.secondarymobileNo"+screenTwoSelf1etsk.secondarymobileNo);
alert("screenTwoSelf1etsk.emailAddress"+screenTwoSelf1etsk.emailAddress);*/



accountSetupEtskObj.AccountCreationETSK(configObj.adapter.HttpETSKAdapter, configObj.procedure.doAccountCreationETSK, parameters);
					
				}
			};
			
			accountSetupEtskFunc.prototype.AccountCreationETSK = function(adapterName, procedureName, parameters){
				serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.doAccountCreationETSKService);
			};
			
			accountSetupEtskFunc.prototype.AccountCreationETSKFailure = function(res){
				
				showAlert("error",res.errorMessage);
			};
			
			accountSetupEtskFunc.prototype.AccountCreationETSKSuccess = function(res){

				$("#flexiRechargeetsk,#flexiPlanInfo2,#ViewFinalSumm_Etsk,#MutiTVPacks_Etsk,#MutiTVPacksss1_Etsk").hide();

				subPackStore={};
				/*Binge plus  payable cr starts*/
				bingeplus_box = res.bingepluspayablebox;
				notapplicable_bingeplusbox = res.notapplicableboxBingeplus.split('~');
				/*Binge plus  payable cr ends*/

				/*Code added by suresh for reseting the pincode dropdown starts*/	
/*	$("#TSAccSetUpDetails_Town_etsk").empty();
	$("#TSAccSetUpDetails_Town_etsk").prepend("<option value='' selected >Select Town Code/Town/Locality</option>");                                                              
	$("#TSAccSetUpDetails_Town_etsk").selectmenu("refresh");

	$("#TSAccSetUpDetails_languageSelect_etsk").empty();
	$("#TSAccSetUpDetails_languageSelect_etsk").prepend("<option value='' selected >Select Primary Language</option>");                                                   
	$("#TSAccSetUpDetails_languageSelect_etsk").selectmenu("refresh");

	$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").empty();
	$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").prepend("<option value='' selected >Select Secondary Language</option>");                                                   
	$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").selectmenu("refresh");

	$("#TSAccSetUpDetails_Box_etsk").empty();
	$("#TSAccSetUpDetails_Box_etsk").prepend("<option value='' selected >Select Box Type</option>");                                                       
	$("#TSAccSetUpDetails_Box_etsk").selectmenu("refresh");
*/	
/**code ends */	
				$("#TSAccSetUpDetails_etsk").hide();
			//add the header text for etsk	
			/**code added by Suresh for header change */
			//$('.headerText').text(selectedLang['repushOrderModuleHeader']);
				$("#TSAccSetUpPackSel_etsk").show();
			/**Following code added by Suresh for filter CR */	
				applyFilterLang.length = 0;
				applyFilterGenre.length = 0;
				applyFilterContent.length = 0;
				bfrApplyFilterLang.length = 0;
				bfrApplyFilterGenre.length = 0;
				bfrApplyFilterContent.length = 0;
			/**Filter CR code ends */	
				/**code added by Suresh for hiding blue accordion in eTSK page */
/*
$("#popularPacks_etsk").hide();
$("#tataskyPacks_etsk").hide();
$("#broadcastPacks_etsk").hide();
$("#alacartePacks_etsk").hide();
$("#bingePacks_etsk").hide();
*/
/**code ends */
			
				//$.mobile.changePage('#TSAccSetUpPackSel_etsk');

				tskValue= parseInt(res.tskValue);

				$("#TSPrefereddate_etsk,#TSDemoAccSetUpPackSel_etsk").hide();
				$("#TSprimaryslot_etsk,#TSprimaryslotsfield_etsk,Tsavailableslots_etsk").hide();
				
				$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
				boxTypeForRepush = res.boxType;
			/*Binge plus  payable cr starts*/
				
				boxTypeForRepush1 = res.boxType2;
				boxTypeForRepush2 = res.boxType3;
				boxTypeForRepush3 = res.boxType4;
				/*Binge plus  payable cr ends*/

				/*boxTypeForRepush = res.boxType;
				
				
				repushETSK=res.requestType;

	
				if(boxTypeForRepush=='Standard')
				{
					boxTypeForRepush='SD';
				}*/
				
				try
				{
					
					//Added by Tousif for CR OCS
					serviceRegionId =res.serviceRegionId;
					ocsFlag = res.ocsFlag;
					//alert("ocsFlag"+res.ocsFlag);
					//added by karthi
					tempNCFValue=0;
					finalAmountTrai=0;
					/*secondarybasePackAmountTrai1=0;
					secondarybasePackAmountTrai2=0;
					secondarybasePackAmountTrai3=0;*/
					//end
					//valueRechargePopulate=0;
					
					
					
					popularPacksSelectedDetails=[];
					alacartePacksSelectedDetails=[];
					tataskyPacksSelectedDetails=[];
					broadcastPacksSelectedDetails=[];
					slectedAllPacks=[];
					selectedAllPacks=[];
					/*bingeplus change starts suresh*/
					selectedAllPacksCategoryETSK=[];
					/*bingeplus change ends suresh*/
					bingeplusselectedpacks = [];
				
					droppinPackPrice="";
					$("#selctedPacksDisplayPrimaryAndRepush_trai").empty();
					$('#TataskyDropdwnDiv_trai').empty();
					$('#BroadcastDropdwnDiv_trai').empty();
					$('#PopularDropdwnDiv_trai').empty();
					$('#AlacarteDropdwnDiv_trai').empty();
					$('#bingeplusDropdwnDiv_trai').empty(); //Binge plus payable code starts-ends
					
					
					subscriberID=res.subID;
					bookingFormNumber=res.bookingFormNumber;
					
					dealerCode=res.dealerCode;

					// Booking number and Subscriber ID are now generated. Create Firebase record now.
					saveBookingDetailsToFirebaseETSK(false);

					var offer_Category="";

					/*addOnPackageData=[];
					regionalPackageSiebelNameArray=[];*/
					$(".ui-li-count").css("display","none");
					$("#TSAccSetUpDetails_etsk,#DemoAccSetupInputPage").hide();
					
					$("#TSAccSetUpPackSel_etsk,#addOnPacks_etsk,#TSAccSetUpPackSel_UomHeading,#primaryAccUom_etsk,#uomHeading_Astrik").show();
					//$("#TSAccSetUpPackSel_SubID_trai").text("SUBSCRIBER ID - "+subscriberID);
		
				$("#TSAccSetUpPackSel_SubID_etsk").text(selectedLang['subIDRechargeLabel1']+" - "+subscriberID);
				$("#TSAccSetUpPackSel_bookingFormNumber_etsk").text(selectedLang['etskbookingformnumber']+" - "+bookingFormNumber);
				
					var offerCategory=res.offerCategory;
					
				
					setTimeout(function(){

						
						for(var i = 0; i < offerCategory.length; i++)
						{
							offer_Category = offer_Category+"<option value="+"'"+offerCategory[i]+"'"+">"+offerCategory[i]+"</option>";
						}

						
						// mgm annual end
						var packageData=[];
						var packageData1=[];  //added by ganesh for cr14791
						var uniqueUOMList=[];
						var data = res.packageName;
						$.each(data,function(index1,packageNameData){
							var offerCatArray2 = packageNameData['OfferCategory'];
							var packageInfoArr = packageNameData['PackageInfo'];
							$.each(packageInfoArr,function(index2,packageInfoData){

								var packageNameOffer = packageInfoData['packName'];
								var pricePt = packageInfoData['pricePt'];
								var uom = packageInfoData['uom'];     //added by ganesh for cr14791
								var productLine= packageInfoData['productLine'];   //added by ganesh for cr14791
								packageData.push({packName:packageNameOffer,pricePt:pricePt,productLine:productLine,uom:uom}); //changed by ganesh for cr14791
								packageData1.push(uom);  //changed by ganesh for cr14791
								//packageData.push({packName:packageNameOffer,pricePt:pricePt});
							});
							offerCatWithPackagetrai[offerCatArray2] = packageData;
							uniqueUOMList=unique(packageData1);   //added by ganesh for cr14791
							//var uniqueUOMList=packageData1;
							offerCatWithUomtrai[offerCatArray2] = uniqueUOMList;  //added by ganesh for cr14791
							packageData=[];
							packageData1=[];     //added by ganesh for cr14791
						});
						 
						$("#TSAccSetUpPackSel_OfferName_etsk").html("").append(offer_Category);
					/**The following code commented by Suresh for Filter CR */	
					//	$("#TSAccSetUpPackSel_OfferName_etsk").prepend("<option value='' selected >Select Offer Category</option>");
					//	$("#TSAccSetUpPackSel_OfferName_etsk option[value='']").prop("selected", true);
					/**commenting ends */	

					/**The following code added by Suresh for Filter CR */
						$('#TSAccSetUpPackSel_OfferName_etsk').val($('#TSAccSetUpPackSel_OfferName_etsk').find('option').first().val());
						$("#TSAccSetUpPackSel_OfferName_etsk").selectmenu("refresh");
					/*Code added ends */
						
					/**The following code commented by Suresh for Filter CR */		
						//$("#TSAccSetUpPackSel_PackName_etsk").html("").append("<option value=''>Select DD FTA Pack</option>");
						$("#TSAccSetUpPackSel_PackName_etsk").prop( "disabled", true );
					/**commenting ends */
						//shiva end

						$("#TSAccSetUpPackSel_PackName_etsk").attr("disabled","disabled");
						//regional pack
						  
					//	$("#TSAccSetUpPackSel_Uom_etsk").html("").append("<option value=''>Select Package Duration</option>");
						$("#TSAccSetUpPackSel_Uom_etsk").html("").append("<option value=''>"+selectedLang['selectFTADuration']+"</option>");
						$("#TSAccSetUpPackSel_Uom_etsk" ).prop( "disabled", true );
						$("#TSAccSetUpPackSel_Uom_etsk").attr("disabled","disabled");
						
						//end regional pack	
						
						/**The following code added by Suresh for Filter-CR */
						basePackAmountTrai=0;
						finalAmountTrai=0;
						CommonFunctions.resetFields();
						 $("#TSAccSetUpPackSel_Save_etsk").hide();
						 $("#TSAccSetUpPackSel_Save_rental_etsk").show();
						 $('#TSDemoAccSetUpPackSel_etsk').hide();
							$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
							$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
							

						var checkboxes = document.getElementsByTagName('input');

							for (var i = 0; i < checkboxes.length; i++) {
							   
								if (checkboxes[i].type == 'checkbox') {
									checkboxes[i].checked = false;
								}
							}
					  selectedPacksArray=[];

					//end
						
					var offerCat=$("#TSAccSetUpPackSel_OfferName_etsk").val(); 
					$("#TSAccSetUpPackSel_Uom_etsk").attr("disabled",false);
					var uomData = offerCatWithUomtrai[offerCat];
					var package_Uom="";
					
					for(var i=0;i<uomData.length;i++){
						package_Uom = package_Uom+"<option value="+"'"+uomData[i]+"'"+">"+uomData[i]+"</option>";
					}
					
					

					 $("#TSAccSetUpPackSel_Uom_etsk").val("");
					 $("#TSAccSetUpPackSel_Uom_etsk option[value='']").prop("selected", true);
					 $("#TSAccSetUpPackSel_Uom_etsk").selectmenu("refresh");
					 $('#TSAccSetUpPackSel_Uom_etsk').empty();
					 
					 $("#TSAccSetUpPackSel_Uom_etsk").html("").append(package_Uom);
				//	 $("#TSAccSetUpPackSel_Uom_etsk").prepend("<option value='' selected>Select Package Duration</option>");
					 $("#TSAccSetUpPackSel_Uom_etsk").prepend("<option value='' selected>"+selectedLang['selectFTADuration']+"</option>");
					 $("#TSAccSetUpPackSel_Uom_etsk option[value='']").prop("selected", true);
				
						
						/**Fitler CR code ends */

						//added for trai
						$("#TSAccSetUpPackSel_Save_rental_etsk").show();
						$("#TSAccSetUpPackSel_Save_etsk").hide();
						$("#secletedPackagesid_etsk").hide();
						$("#secletedPackagesid1_etsk").hide();
						
						$('#popularPacks_etsk').hide();
						$('#tataskyPacks_etsk').hide();
						$('#broadcastPacks_etsk').hide();
						$('#alacartePacks_etsk').hide();
						$('#bingePacksplus_etsk').hide();
						
						$('#bingePacks_etsk').hide();
						
						$('#TSDemoAccSetUpPackSel_etsk').hide();
						$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
						$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
						
						//end
						/*$("#SecondaryPacks").hide();
						$("#MutiTVPacks").hide();
						$("#MutiTVPacksss1").hide();*/
						$("#secletedPackagesid_etsk").hide();
						
						/*if(res.bingeEligible=="N")
							{
							$("#bingeBoxId").hide();
							$("#TSAccSetUpPackSel_BingeOffers_etsk").hide();
							$("#TSAccSetUpPackSel_PackDetail_Binge_etsk").hide();
							$("#TSAccSetUpPackSel_PackName_Binge_etsk").hide();
						
							
							$('#bingePacks_etsk').hide();
							$('#ulAddOnPacks_trai').hide();
							
							$("#BingeDropdwnDiv_etsk").hide();
							}
						else{
							$("#bingeBoxId").show();
							$("#TSAccSetUpPackSel_BingeOffers_etsk").show();
							$("#TSAccSetUpPackSel_PackDetail_Binge_etsk").show();
							$("#TSAccSetUpPackSel_PackName_Binge_etsk").show();
						
							
							$('#bingePacks_etsk').show();
							$('#ulAddOnPacks_trai').show();
							$("#BingeDropdwnDiv_etsk").show();
						}*/
					
							//newcustomeroffer
							//alert("res.errorMessage"+res.errorMessage);
							$("#TSAccSetUpPackSel_PackName_Popular_etsk").empty();
							var popularList=res.PopularPacks;
							var popularListsplit=popularList.split('~');
							 //ETSK reg under partnerQuote
							var popularListsplitSelected="";

							for (var i=0;i<popularListsplit.length;i++)
							{
							$('#TSAccSetUpPackSel_PackName_Popular_etsk').append($('<option>', {
							value: popularListsplit[i],
							text: popularListsplit[i]
						}));

								//ETSK reg under partnerQuote start
								if (quotationModPincode_etsk) {
									if (popularListsplit[i] == pqPopularSelPri_etsk) {
										popularListsplitSelected = popularListsplit[i];
									}
								}

								//ETSK reg under partnerQuote ends


							}
							 $("#TSAccSetUpPackSel_PackName_Popular_etsk").prepend("<option value='' selected >"+selectedLang['selectcustomerNewOffers']+"</option>");
							 $("#TSAccSetUpPackSel_PackName_Popular_etsk").selectmenu();

							//ETSK reg under partnerQuote start
							if(quotationModPincode_etsk)
							{
								if(popularListsplitSelected !="")
								{
									$("#TSAccSetUpPackSel_PackName_Popular_etsk option[value='"+popularListsplitSelected+"']").prop("selected", true);
								}
							}	
							//ETSK reg under partnerQuote ends


							 $("#TSAccSetUpPackSel_PackName_Popular_etsk").selectmenu("refresh");
							 //end
							
							//tatasky
									 $("#TSAccSetUpPackSel_PackName_Tatasky_etsk").empty();
									 var tataSkyList=res.TataskyPacks;
									 var tataSkyListsplit=tataSkyList.split('~');
									 var tataSkyCategoryvalues="";
									 
									  //ETSK reg under partnerQuote
									 var tataSkyListsplitSelected="";
 	
									 
									 for(var i = 0; i < tataSkyListsplit.length; i++)
									{
										 tataSkyCategoryvalues = tataSkyCategoryvalues+"<option value="+"'"+tataSkyListsplit[i]+"'"+">"+tataSkyListsplit[i]+"</option>";

										 //ETSK reg under partnerQuote start
										 if(quotationModPincode_etsk)
										 {
											 if(tataSkyListsplit[i] == pqTataskySelPri_etsk)
											 {
												tataSkyListsplitSelected=tataSkyListsplit[i];
											 }
										 }
										 //ETSK reg under partnerQuote ends

									}
									 $("#TSAccSetUpPackSel_PackName_Tatasky_etsk").html("").append(tataSkyCategoryvalues);

									  $("#TSAccSetUpPackSel_PackName_Tatasky_etsk").prepend("<option value='' selected >"+selectedLang['selectTskyBouquets']+"</option>");
									  $("#TSAccSetUpPackSel_PackName_Tatasky_etsk").selectmenu();

									   //ETSK reg under partnerQuote start
									  if(quotationModPincode_etsk)
									  {
										  if(tataSkyListsplitSelected != "")
										  {
											  $("#TSAccSetUpPackSel_PackName_Tatasky_etsk option[value='"+tataSkyListsplitSelected+"']").prop("selected", true);
										  }
									  }
									   //ETSK reg under partnerQuote ends

									  $("#TSAccSetUpPackSel_PackName_Tatasky_etsk").selectmenu("refresh");
								//end  
									 
									 
										  //broadcast
										  
										  $("#TSAccSetUpPackSel_PackName_Broadcast_etsk").empty();
										  var broadCastList=res.BroadCastPacks;
										  var broadCastListsplit=broadCastList.split('~');
										   //ETSK reg under partnerQuote
										   var broadCastListsplitSelected="";

										  for (var i=0;i<broadCastListsplit.length;i++)
										  {	
										  $('#TSAccSetUpPackSel_PackName_Broadcast_etsk').append($('<option>', {
										  value: broadCastListsplit[i],
										  text: broadCastListsplit[i]
									  }));

									   //ETSK reg under partnerQuote start
									  if(quotationModPincode_etsk)
									  {
										  if(broadCastListsplit[i] == pqBroadcastSelPri_etsk)
										  {
											  broadCastListsplitSelected=broadCastListsplit[i];
										  }
									  }
									   //ETSK reg under partnerQuote ends

										  }
										   $("#TSAccSetUpPackSel_PackName_Broadcast_etsk").prepend("<option value='' selected >"+selectedLang['selectbroadcasterCategory']+"</option>");
										   $("#TSAccSetUpPackSel_PackName_Broadcast_etsk").selectmenu();

										    //ETSK reg under partnerQuote starts
										   if(quotationModPincode_etsk)
										   {
											 if(broadCastListsplitSelected!="")
											 {
												 $("#TSAccSetUpPackSel_PackName_Broadcast_etsk option[value='"+broadCastListsplitSelected+"']").prop("selected", true);
											 } 
										   }
										    //ETSK reg under partnerQuote ends

										   $("#TSAccSetUpPackSel_PackName_Broadcast_etsk").selectmenu("refresh");
										   //end

								 
												
											//alacarte
												$("#TSAccSetUpPackSel_PackName_Alacarte_etsk").empty();
												var alacarteList=res.AlacartePacks;
												var alacarteListsplit=alacarteList.split('~');

												//ETSK reg under partnerQuote
												var alacarteListsplitSelected="";
												for (var i=0;i<alacarteListsplit.length;i++)
												{
												$('#TSAccSetUpPackSel_PackName_Alacarte_etsk').append($('<option>', {
												value: alacarteListsplit[i],
												text: alacarteListsplit[i]
											}));

											//ETSK reg under partnerQuote starts
											if(quotationModPincode_etsk)
											{
												if(alacarteListsplit[i] == pqAlacarteSelPri_etsk)
												{
													alacarteListsplitSelected=alacarteListsplit[i];
												}
											}
											//ETSK reg under partnerQuote ends

												}
												 $("#TSAccSetUpPackSel_PackName_Alacarte_etsk").prepend("<option value='' selected >"+selectedLang['selectAlacarteCategory']+"</option>");
												 $("#TSAccSetUpPackSel_PackName_Alacarte_etsk").selectmenu();

												//ETSK reg under partnerQuote starts
												if (quotationModPincode_etsk) {
													if (alacarteListsplitSelected != "") {
														$("#TSAccSetUpPackSel_PackName_Alacarte_etsk option[value='" + alacarteListsplitSelected + "']").prop("selected", true);
													}
												}
												//ETSK reg under partnerQuote ends


												 $("#TSAccSetUpPackSel_PackName_Alacarte_etsk").selectmenu("refresh");
												//end 
												 
												/*Binge plus  payable cr starts*/
												boxx=$("#TSAccSetUpDetails_Box_etsk").val();
												boxx2=$("#TSAccSetUpDetails_Box2_etsk").val();
												boxx3=$("#TSAccSetUpDetails_Box3_etsk").val();
												boxx4=$("#TSAccSetUpDetails_Box4_etsk").val();
												for(var i=0;i<notapplicable_bingeplusbox.length;i++){
													if($("#TSAccSetUpDetails_offers_etsk").val() == notapplicable_bingeplusbox[i] ){
														var selected_box = '';
														//fselected_box= notapplicable_bingeplusbox[i];
														selected_box= notapplicable_bingeplusbox[i];
													}
												}
												if(selected_box){
													if(boxx == bingeplus_box){
														$("#bingeplusBoxId_etsk").hide();
														$("#bingePacksplus_etsk").hide();
														
													}

												}
												else if(boxx == bingeplus_box || boxx2 == bingeplus_box|| boxx3 == bingeplus_box || boxx4 == bingeplus_box || boxTypeForRepush == bingeplus_box || boxTypeForRepush1 == bingeplus_box || boxTypeForRepush2 == bingeplus_box || boxTypeForRepush3 == bingeplus_box) {
													$("#bingeplusBoxId_etsk").show();
													$("#bingePacksplus_etsk").hide();
												}
												else{
													$("#bingeplusBoxId_etsk").hide();
													$("#bingePacksplus_etsk").hide();
												}
												$("#TSAccSetUpPackSel_PackName_Bingeplus_etsk").empty();
												var bingeplusList=res.BingeplusPacks;
												fBingeList=res.BingeplusPacks;
													 fBingeListsplit=fBingeList.split('~');
												var bingeplussplit=bingeplusList.split('~');


												//ETSK reg under partnerQuote
												var bingeplusListsplitSelected="";
												for (var i=0;i<bingeplussplit.length;i++)
												{
												$('#TSAccSetUpPackSel_PackName_Bingeplus_etsk').append($('<option>', {
												value: bingeplussplit[i],
												text: bingeplussplit[i]
											}));

											//ETSK reg under partnerQuote starts
											if(quotationModPincode_etsk)
											{
												if(bingeplussplit[i] == pqBingeplusSelPri_etsk)
												{
													bingeplusListsplitSelected=bingeplussplit[i];
												}
											}
											//ETSK reg under partnerQuote ends

												}
												 $("#TSAccSetUpPackSel_PackName_Bingeplus_etsk").prepend("<option value='' selected >"+selectedLang['selectbingeplusCategory']+"</option>");
												 $("#TSAccSetUpPackSel_PackName_Bingeplus_etsk").selectmenu();

												//ETSK reg under partnerQuote starts
												if (quotationModPincode_etsk) {
													if (bingeplusListsplitSelected != "") {
														$("#TSAccSetUpPackSel_PackName_Bingeplus_etsk option[value='" + bingeplusListsplitSelected + "']").prop("selected", true);
													}
												}
												//ETSK reg under partnerQuote ends


												 $("#TSAccSetUpPackSel_PackName_Bingeplus_etsk").selectmenu("refresh");
												//end 
												/*Binge plus  payable cr ends*/
												 
												
			/**The following code added by Suresh for filter CR */		
					$('#checkbox-choice-others,#checkbox-choice-gujarati,#checkbox-choice-tamil,#checkbox-choice-malayalam,#checkbox-choice-punjabi,#checkbox-choice-bengali,#checkbox-choice-english,#checkbox-choice-odia,#checkbox-choice-telugu,#checkbox-choice-hindi,#checkbox-choice-kannada,#checkbox-choice-marathi,#checkbox-choice-bangla').prop('checked', false);
					$('#checkbox-choice-BengaliRegional,#checkbox-choice-EnglishEntertainment,#checkbox-choice-EnglishMovies,#checkbox-choice-Entertainment,#checkbox-choice-HindiEntertainment,#checkbox-choice-HindiMovies,#checkbox-choice-Kids,#checkbox-choice-KnowledgeAndLifestyle,#checkbox-choice-Movies,#checkbox-choice-Music,#checkbox-choice-News,#checkbox-choice-Others,#checkbox-choice-PunjabiRegional,#checkbox-choice-Spiritual,#checkbox-choice-Sports,#checkbox-choice-TataSkyServices').prop('checked', false);
					$('#checkbox-choice-Hd,#checkbox-choice-StandardDefinition').prop('checked', false);
					
					// $("#PopularDropdwnDiv_etsk").empty();
					// $('#popularPacks_etsk').hide();
					$("#TSAccSetUpPackSel_PackDetail_Popular_etsk_UOM").hide();
					
					// $("#TataskyDropdwnDiv_etsk").empty();
					// $('#tataskyPacks_etsk').hide();
					$("#TSAccSetUpPackSel_PackDetail_Tatasky_etsk_UOM").hide();
					
					// $("#BroadcastDropdwnDiv_etsk").empty();
					// $('#broadcastPacks_etsk').hide();
					$("#TSAccSetUpPackSel_PackDetail_Broadcast_etsk_UOM").hide();
					
					// $("#AlacarteDropdwnDiv_etsk").empty();
					// $('#alacartePacks_etsk').hide();
					$("#TSAccSetUpPackSel_PackDetail_Alacarte_etsk_UOM").hide();
					$("#TSAccSetUpPackSel_PackDetail_Bingeplus_etsk_UOM").hide(); /*Binge plus  payable cr starts-ends*/

					$("#TSAccSetUpPackSel_PackDetail_Binge_etsk_UOM").hide();
			/**filter CR code ends */												

												 //code for binge
												 
											/*	 if(res.bingeEligible=='Y'){
									  //code added by karthik for binge chk	  		
													$("#bingeBoxId_etsk").show();
									//code added by Suresh for binge blue accordion hide
													$("#bingePacks_etsk").hide();				
													$("#TSAccSetUpPackSel_BingeOffers_etsk").show();
							$("#TSAccSetUpPackSel_PackDetail_Binge_etsk").show();
							$("#TSAccSetUpPackSel_PackName_Binge_etsk").show();
						
							
						
							$('#ulAddOnPacks_trai').show();
							
							$("#BingeDropdwnDiv_etsk").show();


													$("#TSAccSetUpPackSel_PackName_Binge_etsk").empty();
													 fBingeList=res.BingePacks;
													 fBingeListsplit=fBingeList.split('~');
													  var BingeList=res.BingePacks;
													  var BingeListsplit=BingeList.split('~');
													  for (var i=0;i<(BingeListsplit.length-1);i++)
													  {
													  $('#TSAccSetUpPackSel_PackName_Binge_etsk').append($('<option>', {
													  value: BingeListsplit[i],
													  text: BingeListsplit[i]
												  }));
													  }
													   $("#TSAccSetUpPackSel_PackName_Binge_etsk").prepend("<option value='' selected >"+selectedLang['selectbingeCategory']+"</option>");
													   $("#TSAccSetUpPackSel_PackName_Binge_etsk").selectmenu();
													   $("#TSAccSetUpPackSel_PackName_Binge_etsk").selectmenu("refresh"); 
												 }else{
													
													
													
													$("#bingeBoxId_etsk").hide();
													
							$("#TSAccSetUpPackSel_BingeOffers_etsk").hide();
							$("#TSAccSetUpPackSel_PackDetail_Binge_etsk").hide();
							$("#TSAccSetUpPackSel_PackName_Binge_etsk").hide();
						
							
							$('#bingePacks_etsk').hide();
							$('#ulAddOnPacks_trai').hide();
							
							$("#BingeDropdwnDiv_etsk").hide();
												 }
												*/
										   //end
						

				//code added by Suresh for clearing selected Packs accordion

						$("#selctedPacksDisplayPrimaryAndRepush_etsk").empty();

						
					/*etsk multi tv CR starts*/
					var uomValueEtsk = uomData[0];
					for(var uomIndex in uomData) {
						if(uomData[uomIndex] == 'Monthly')
						uomValueEtsk = uomData[uomIndex];
					}
					
					$("#TSAccSetUpPackSel_Uom_etsk option[value='"+uomValueEtsk+"']").prop("selected", true);
					$("#TSAccSetUpPackSel_Uom_etsk").selectmenu("refresh");

					accountSetupEtskObj.autoMonthlyPackSel();

					/*etsk multi tv CR ends*/
						screenThreeSelf1etsk = new screenThree1etsk();
						screenThreeSelf1etsk.translateScreen(selectedLang);
						screenThreeSelf1etsk.setScreenLabels();
					},50);	
					 
				}
				catch (ex) 
				{
					showAlert("error", Messages.catchError);
					return;
				}
			};
			
			
			screenThree1etsk.prototype.translateScreen = function(response1){
				screenThreeSelf1etsk.subId = response1.subIdLabel;
				screenThreeSelf1etsk.pricePoint = response1.pricePoint;
				screenThreeSelf1etsk.packageName = response1.package;
				screenThreeSelf1etsk.packageOne = response1.package1;
				screenThreeSelf1etsk.packageTwo = response1.package2;
				screenThreeSelf1etsk.addOn = response1.addOns;
				screenThreeSelf1etsk.notification = response1.notification;
				screenThreeSelf1etsk.notificationVal = response1.notificationVal;
				screenThreeSelf1etsk.amount = response1.rechargeAmount;
				screenThreeSelf1etsk.pin = response1.evd;
				/*screenThreeSelf1.saveBTN = response.submit;
				screenThreeSelf1.cancelBTN = response.cancel;*/
				screenThreeSelf1etsk.saveBTN1 = response1.submit1;
				screenThreeSelf1etsk.getRentalPack=response1.rental;
				screenThreeSelf1etsk.cancelBTN1 = response1.cancel1;
				screenThreeSelf1etsk.addOn2 = response1.addOns2;
				screenThreeSelf1etsk.addOn3 = response1.addOns3;
				//paid regional pack
				screenThreeSelf1etsk.paidRegional = response1.PaidRegionalPack;

				//added by karthi
				screenThreeSelf1etsk.package1 = response.package;
				screenThreeSelf1etsk.package2 = response.package;
				screenThreeSelf1etsk.package3 = response.package;
				
				//end
			};
			screenThree1etsk.prototype.setScreenLabels = function(){
				
					$('.headerText').text(selectedLang['accountSetupEtskFunc']);
					$("#TSAccSetUpPackSel_SubIDLabel").text(screenThreeSelf1etsk.subId);
					$("#TSAccSetUpPackSel_PricePoint").text(screenThreeSelf1etsk.pricePoint );
					$("#TSAccSetUpPackSel_PackNameLabel_etsk").text(screenThreeSelf1etsk.packageName);
					$("#TSAccSetUpPackSel_Pack1Label").text(screenThreeSelf1etsk.packageOne);
					$("#TSAccSetUpPackSel_NotificationValue").html(screenThreeSelf1etsk.notificationVal);
					$("#TSAccSetUpPackSel_AddonLabel").text(screenThreeSelf1etsk.addOn);
					$("#TSAccSetUpPackSel_NotificationLabel").text(screenThreeSelf1etsk.notification );
					$("#TSAccSetUpPackSel_RechargeLabel").text(screenThreeSelf1etsk.amount);
					$("#TSAccSetUpPackSel_EVDPIN").text(screenThreeSelf1etsk.pin);
					//$("#TSAccSetUpPackSel_Save").val(screenThreeSelf1.saveBTN);
					//$("#TSAccSetUpPackSel_Cancel").val(screenThreeSelf1.cancelBTN);
					//added for trai
					$("#TSAccSetUpPackSel_Save_etsk").val(screenThreeSelf1etsk.saveBTN1);
					$("#TSAccSetUpPackSel_Save_rental_etsk").val(screenThreeSelf1etsk.getRentalPack);
					$("#TSAccSetUpPackSel_Cancel_etsk").val(screenThreeSelf1etsk.cancelBTN1);
					//end
					$("#TSAccSetUpPackSel_AddonLabel_2").text(screenThreeSelf1etsk.addOn2);
					$("#TSAccSetUpPackSel_AddonLabel_3").text(screenThreeSelf1etsk.addOn3);
					//paid Regional
					$("#TSAccSetUpPackSel_Paid_Regional_Label").text(screenThreeSelf1etsk.paidRegional);
					$("#TSAccSetUpPackSel_UomHeading").text(selectedLang['frequency']);
				
			};
			
			
			
		
	/**The following code needs to be changed */		
			$(document).on('change', '#TSAccSetUpPackSel_OfferName_etsk', function(){
				
					basePackAmountTrai=0;
					finalAmountTrai=0;
					CommonFunctions.resetFields();
					 $("#TSAccSetUpPackSel_Save_etsk").hide();
					 $("#TSAccSetUpPackSel_Save_rental_etsk").show();
					 $('#TSDemoAccSetUpPackSel_etsk').hide();
						$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
						$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
						

					var checkboxes = document.getElementsByTagName('input');

						for (var i = 0; i < checkboxes.length; i++) {
						   
							if (checkboxes[i].type == 'checkbox') {
								checkboxes[i].checked = false;
							}
						}
				  selectedPacksArray=[];

				//end
					
				var offerCat=$("#TSAccSetUpPackSel_OfferName_etsk").val(); 
				$("#TSAccSetUpPackSel_Uom_etsk").attr("disabled",false);
				var uomData = offerCatWithUomtrai[offerCat];
				var package_Uom="";
				for(var i=0;i<uomData.length;i++){
					package_Uom = package_Uom+"<option value="+"'"+uomData[i]+"'"+">"+uomData[i]+"</option>";
				}
				
				 $("#TSAccSetUpPackSel_Uom_etsk").val("");
				 $("#TSAccSetUpPackSel_Uom_etsk option[value='']").prop("selected", true);
				 $("#TSAccSetUpPackSel_Uom_etsk").selectmenu("refresh");
				 $('#TSAccSetUpPackSel_Uom_etsk').empty();
				 
				 $("#TSAccSetUpPackSel_Uom_etsk").html("").append(package_Uom);
			//	 $("#TSAccSetUpPackSel_Uom_etsk").prepend("<option value='' selected>Select Package Duration</option>");
				 $("#TSAccSetUpPackSel_Uom_etsk").prepend("<option value='' selected>"+selectedLang['selectFTADuration']+"</option>");
				 $("#TSAccSetUpPackSel_Uom_etsk option[value='']").prop("selected", true);
					
				
			});
			
			
			$(document).on('change', '#TSAccSetUpPackSel_Uom_etsk', function(){
				
				basePackAmountTrai=0;
				finalAmountTrai=0;
				CommonFunctions.resetFields();
				 $("#TSAccSetUpPackSel_Save_etsk").hide();
				 $("#TSAccSetUpPackSel_Save_rental_etsk").show();
				 $('#TSDemoAccSetUpPackSel_etsk').hide();
					$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
					$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
					

					 var checkboxes = document.getElementsByTagName('input');
				 
						 for (var i = 0; i < checkboxes.length; i++) {
							
							 if (checkboxes[i].type == 'checkbox') {
								 checkboxes[i].checked = false;
							 }
						 }
						 selectedAllPacks=[];
						 /*bingeplus change starts surersh*/
						selectedAllPacksCategoryETSK=[];
						/*bingeplus change ends suresh*/
						 bingeplusselectedpacks=[];
				
				//end
				
				
				
				var offerCat=$("#TSAccSetUpPackSel_OfferName_etsk").val(); 
				var offerUom=$("#TSAccSetUpPackSel_Uom_etsk").val(); 
				$("#TSAccSetUpPackSel_PackName_etsk").attr("disabled",false);
				var packData = offerCatWithPackagetrai[offerCat];
				var package_Name="";
				
				var sortArray = packData;
				sortArray.sort(function(a,b) {
					if ( a.packName < b.packName )
						return -1;
					if ( a.packName > b.packName )
						return 1;
					return 0;
				} );


				packData=sortArray;
				for(var i=0;i<packData.length;i++){
					if (packData[i].uom == offerUom)  //added by ganesh for CR 14791
					{
				 package_Name = package_Name+"<option name="+"'"+packData[i].productLine+"'"+" value="+"'"+packData[i].pricePt+"'"+">"+packData[i].packName+"</option>";
					}
					
				}
				$("#TSAccSetUpPackSel_PackName_etsk").val("");
				$("#TSAccSetUpPackSel_PackName_etsk option[value='']").prop("selected", true);
				$("#TSAccSetUpPackSel_PackName_etsk").selectmenu("refresh");
				$('#TSAccSetUpPackSel_PackName_etsk').empty();
				$("#TSAccSetUpPackSel_PackName_etsk").html("").append(package_Name);
			/**The following code commented by Suresh for Filter CR */	
			//	$("#TSAccSetUpPackSel_PackName_etsk").prepend("<option value='' selected>Select DD FTA Pack</option>");
			//	$("#TSAccSetUpPackSel_PackName_etsk option[value='']").prop("selected", true);
			/**Comment ends */
			/**The following code added by Suresh for Filter CR */	
				$('#TSAccSetUpPackSel_PackName_etsk').val($('#TSAccSetUpPackSel_PackName_etsk').find('option').first().val());
				//$("#TSAccSetUpPackSel_PackName_etsk").selectmenu();
				$("#TSAccSetUpPackSel_PackName_etsk").selectmenu("refresh");
			/**code ends */

			/**The following code added by Suresh for Filter CR */
					
			basePackAmountTrai=0;
			finalAmountTrai=0;
			CommonFunctions.resetFields();
			valueRechargePopulate=0;
			$('#TSAccSetUpPackSel_RechargeAmount_etsk').val("0");
		
			
			 $("#TSAccSetUpPackSel_Save_etsk").hide();
			 $("#TSAccSetUpPackSel_Save_rental_etsk").show();
			 $('#TSDemoAccSetUpPackSel_etsk').hide();
				$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
				$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
				
				
				
			var checkboxes = document.getElementsByTagName('input');

				for (var i = 0; i < checkboxes.length; i++) {
				   
					if (checkboxes[i].type == 'checkbox') {
						checkboxes[i].checked = false;
					}
				}

				selectedAllPacks=[];
				/*bingeplus change starts suresh*/
				selectedAllPacksCategoryETSK=[];
				/*bingeplus change ends suressh*/
				bingeplusselectedpacks=[];
				

			
			$("#selctedPacksDisplayPrimaryAndRepush_etsk").empty();
			productLine=$(this).find('option:selected').attr("name");
			//alert("productLine"+productLine);
			pricePointPackage=0;
			valueRechargePopulate=0;
			pricePointPackage=$("#TSAccSetUpPackSel_PackName_etsk").val();

			if(pricePointPackage=="")
			{
				pricePointPackage=0;
			}
			//old
			 //basePackAmountTrai=parseFloat(pricePointPackage)-parseInt(pricepointTSKPrice)+tskValue;
			 basePackAmountTrai=parseFloat(pricePointPackage)+tskValue;
			 finalAmountTrai=basePackAmountTrai;
		  
			
			//old
			//valueRechargePopulate=parseFloat(sumAddOn_popular)+parseFloat(sumAddOn_tatasky)+parseFloat(sumAddOn_broadcast)+parseFloat(sumAddOn_alacarte)+parseFloat(pricePointPackage)-parseInt(pricepointTSKPrice);
			 valueRechargePopulate=parseFloat(sumAddOn_popular)+parseFloat(sumAddOn_tatasky)+parseFloat(sumAddOn_broadcast)+parseFloat(sumAddOn_alacarte)+parseFloat(pricePointPackage)+parseFloat(sumAddOn_bingeplus /*Binge plus  payable cr starts -ends*/); 
			if(valueRechargePopulate<=0)
			{
				valueRechargePopulate=0;
			}

	
			
			$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(finalAmountTrai);
		
			//ETSK reg under partnerQuote starts
			if(quotationModPincode_etsk){

				var temp=$('<ul data-role="listview">');
			
				selectedAllPacks=glbSelectedPacksArrayPQ_etsk;
				selectedAllPacksCategoryETSK=glbSelectedPacksCategoryArrayPQ_etsk;
				
			  for(var i = 0; i <selectedAllPacks.length; i++)
			  {

				  if(i==0){
					  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
					  
				  }else{
					  
					var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
					if(subPackStore[selectedAllPacks[i]]) {
						for(var subPack in subPackStore[selectedAllPacks[i]]) {
							subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
						}
					}
					subPackVar += '</div>';
	
					var temp2 = $('<li class="item SelectedPacksPopular">');
	
					  temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							  + selectedAllPacks[i]+
								'" name="'
								+ selectedAllPacks[i]
								+ '" data-theme="c" id="SelectedPacks-'+selectedAllPacks[i]+'"><label for="SelectedPacks-'+selectedAllPacks[i]+'" style="color:black;">'
						  +selectedAllPacks[i]
							  /*+" - Rs. "
								+selectedAllPacks[i].pricePt*/
						  + '</label>');// + subPackVar + '</li>');
					
					temp2.append(subPackVar);
					temp.append(temp2);
				  }
				  
			  }
		  
			  $('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
			  
			   $('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');

			}else{

			//ETSK reg under partnerQuote ends

			selectedAllPacks=[];
			/*bingeplus change starts suresh*/
			selectedAllPacksCategoryETSK=[];
			/*bingeplus change ends suresh*/
			screenThreeSelf1etsk.packageName=$("#TSAccSetUpPackSel_PackName_etsk option:selected").text();
			
			
			selectedAllPacks.push(screenThreeSelf1etsk.packageName);
			/*bingeplus change starts suresh*/
			selectedAllPacksCategoryETSK.push(screenThreeSelf1etsk.packageName+"~"+"BasicPacks");
			/*bingeplus change ends suresh*/
			
			//shiva
			if(basePack==""){
				
				selectedAllPacks.unshift(screenThreeSelf1etsk.packageName);
				basePack=screenThreeSelf1etsk.packageName;
			}else{
				
				basePack=screenThreeSelf1etsk.packageName;
				selectedAllPacks.shift();
				selectedAllPacks.unshift(basePack);
			}
			var selectedAllUniquePacks=[];
			$.each(selectedAllPacks, function(i, el){
				
				if($.inArray(el, selectedAllUniquePacks) === -1) selectedAllUniquePacks.push(el);
			});
			
		
			selectedAllPacks=[];
			/*bingeplus change starts  suressh*/
			selectedAllPacksCategoryETSK=[];
			/*bingeplus change ends sureesh*/
			for(var k=0;k<selectedAllUniquePacks.length;k++){
				selectedAllPacks.push(selectedAllUniquePacks[k]);
				/*bingeplus change starts  suresh*/
				selectedAllPacksCategoryETSK.push(selectedAllUniquePacks[k]+"~"+"BasicPacks");
				/*bingeplus change ends suresh*/
			}
		
			  
			  var temp=$('<ul data-role="listview">');
			  //var temp="";
			  //var AddPrice=0;
			  for(var i = 0; i <selectedAllPacks.length; i++)
			  {

				  if(i==0){
					  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
					  
				  }else{
					  
					var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
					if(subPackStore[selectedAllPacks[i]]) {
						for(var subPack in subPackStore[selectedAllPacks[i]]) {
							subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
						}
					}
					subPackVar += '</div>';
	
					var temp2 = $('<li class="item SelectedPacksPopular">');
	
					  temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							  + selectedAllPacks[i]+
								'" name="'
								+ selectedAllPacks[i]
								+ '" data-theme="c" id="SelectedPacks-'+selectedAllPacks[i]+'"><label for="SelectedPacks-'+selectedAllPacks[i]+'" style="color:black;">'
						  +selectedAllPacks[i]
							  /*+" - Rs. "
								+selectedAllPacks[i].pricePt*/
						  + '</label>');// + subPackVar + '</li>');
					
					temp2.append(subPackVar);
					temp.append(temp2);
				  }
				  
			  }
		  
			  $('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
			  
			   $('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');
			/**code ends */

			}
		
			
			});
			
			$(document).on('change', '#TSAccSetUpPackSel_PackName_etsk', function(){
				
				basePackAmountTrai=0;
				finalAmountTrai=0;
				CommonFunctions.resetFields();
				valueRechargePopulate=0;
				$('#TSAccSetUpPackSel_RechargeAmount_etsk').val("0");
			
				
				 $("#TSAccSetUpPackSel_Save_etsk").hide();
				 $("#TSAccSetUpPackSel_Save_rental_etsk").show();
				 $('#TSDemoAccSetUpPackSel_etsk').hide();
					$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
					$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
					
					
					
				var checkboxes = document.getElementsByTagName('input');

					for (var i = 0; i < checkboxes.length; i++) {
					   
						if (checkboxes[i].type == 'checkbox') {
							checkboxes[i].checked = false;
						}
					}

					selectedAllPacks=[];
					/*bingeplus change startssuresh*/
					selectedAllPacksCategoryETSK=[];
					/*bingeplus change ends suresh*/
					

				
				$("#selctedPacksDisplayPrimaryAndRepush_etsk").empty();
				productLine=$(this).find('option:selected').attr("name");
				//alert("productLine"+productLine);
				pricePointPackage=0;
				valueRechargePopulate=0;
				pricePointPackage=$("#TSAccSetUpPackSel_PackName_etsk").val();

				if(pricePointPackage=="")
				{
					pricePointPackage=0;
				}
				//old
				 //basePackAmountTrai=parseFloat(pricePointPackage)-parseInt(pricepointTSKPrice)+tskValue;
				 basePackAmountTrai=parseFloat(pricePointPackage)+tskValue;
				 finalAmountTrai=basePackAmountTrai;
			  
				
				//old
				//valueRechargePopulate=parseFloat(sumAddOn_popular)+parseFloat(sumAddOn_tatasky)+parseFloat(sumAddOn_broadcast)+parseFloat(sumAddOn_alacarte)+parseFloat(pricePointPackage)-parseInt(pricepointTSKPrice);
				 valueRechargePopulate=parseFloat(sumAddOn_popular)+parseFloat(sumAddOn_tatasky)+parseFloat(sumAddOn_broadcast)+parseFloat(sumAddOn_alacarte)+parseFloat(pricePointPackage)+parseFloat(sumAddOn_bingeplus  /*Binge plus  payable cr starts -ends*/);
				if(valueRechargePopulate<=0)
				{
					valueRechargePopulate=0;
				}

		
				
				$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(finalAmountTrai);
			
				selectedAllPacks=[];
				/*bingeplus change starts suresh*/
				selectedAllPacksCategoryETSK=[];
				/*bingeplus change ends suresh*/
				screenThreeSelf1etsk.packageName=$("#TSAccSetUpPackSel_PackName_etsk option:selected").text();
				
				
				selectedAllPacks.push(screenThreeSelf1etsk.packageName);
				/*bingeplus change starts suresh*/
				selectedAllPacksCategoryETSK.push(screenThreeSelf1etsk.packageName+"~"+"BasicPacks");
				/*bingeplus change ends suresh*/
				
				//shiva
				if(basePack==""){
					
					selectedAllPacks.unshift(screenThreeSelf1etsk.packageName);
					basePack=screenThreeSelf1etsk.packageName;
				}else{
					
					basePack=screenThreeSelf1etsk.packageName;
					selectedAllPacks.shift();
					selectedAllPacks.unshift(basePack);
				}
				var selectedAllUniquePacks=[];
				$.each(selectedAllPacks, function(i, el){
					
					if($.inArray(el, selectedAllUniquePacks) === -1) selectedAllUniquePacks.push(el);
				});
				
			
				selectedAllPacks=[];
				/*bingeplus change starts suresh*/
				selectedAllPacksCategoryETSK=[];
				/*bingeplus change ends  suresh*/
				for(var k=0;k<selectedAllUniquePacks.length;k++){
					selectedAllPacks.push(selectedAllUniquePacks[k]);
					/*bingeplus change starts suresh*/
					selectedAllPacksCategoryETSK.push(selectedAllUniquePacks[k]+"~"+"BasicPacks");
					/*bingeplus change ends suresh*/
				}
			
				  
				  var temp=$('<ul data-role="listview">');
				  //var temp="";
				  //var AddPrice=0;
				  for(var i = 0; i <selectedAllPacks.length; i++)
				  {

					  if(i==0){
						  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
						  
					  }else{
						  
						var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
						if(subPackStore[selectedAllPacks[i]]) {
							for(var subPack in subPackStore[selectedAllPacks[i]]) {
								subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
							}
						}
						subPackVar += '</div>';
		
						var temp2 = $('<li class="item SelectedPacksPopular">');
		
						  temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
								  + selectedAllPacks[i]+
									'" name="'
									+ selectedAllPacks[i]
									+ '" data-theme="c" id="SelectedPacks-'+selectedAllPacks[i]+'"><label for="SelectedPacks-'+selectedAllPacks[i]+'" style="color:black;">'
							  +selectedAllPacks[i]
								  /*+" - Rs. "
									+selectedAllPacks[i].pricePt*/
							  + '</label>');// + subPackVar + '</li>');
						
						temp2.append(subPackVar);
						temp.append(temp2);
					  }
					  
				  }
			  
				  $('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
				  
				   $('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');
			});	
			
			
			
			
			
			$(document).on('change', '#TSAccSetUpPackSel_PackName_Popular_etsk', function(){
				  

				 // $("#addOnPacks_trai").hide();
				  $("#TSAccSetUpPackSel_Save_etsk").hide();
				  $("#TSAccSetUpPackSel_Save_rental_etsk").show();
					boxx=$("#TSAccSetUpDetails_Box_etsk").val();
					popularPackCat=$("#TSAccSetUpPackSel_PackName_Popular_etsk").val();
	//				if(boxx!=null || boxx == "Select Box Type")
	//				if(boxx!=null)
					if(!boxx || boxx=="Select Box Type")
					{
						boxx=boxTypeForRepush;
					}
				
					//if(popularPackCat!="Select Popular Category"){
						if(popularPackCat!=""){
							//CR# 29066		
						var parameters = [popularPackCat,boxx,offers_etsk_selected,subscriberID];
						//CR# 29066 end
					//var parameters = [popularPackCat,boxx];	
					accountSetupEtskObj.getPopularPacks(configObj.adapter.EAIAdapter, configObj.procedure.dogetPopularPacksETSK, parameters);

					//code for filter by Suresh

					/**
					 * if {ApplyFilterArray is empty }
					 * var parameters = [popularPackCat,boxx];	
					accountSetupEtskObj.getPopularPacks(configObj.adapter.EAIAdapter, configObj.procedure.dogetPopularPacks, parameters);
							else
							{
								var parameters = [popularPackCat,langPackArray,genrePackArray,contentPackArray];	
					accountSetupEtskObj.getPopularPacks(configObj.adapter.EAIAdapter, configObj.procedure.dogetPopularPacksFilterArray, parameters);
							}

					 */
					}
					else {
						$('#popularPacks_etsk').hide();
					}
					$('#PopularDropdwnDiv_etsk input:checked').each(function() {
						
						
						popularPacksSelectedDetails.push(this.name);
						
						
					});
				
					$('#PopularDropdwnDiv_etsk input:not(:checked)').each(function() {
							//alert("in unchecked ");
							var index = popularPacksSelectedDetails.indexOf(this.name);    
							if (index !== -1) {
								popularPacksSelectedDetails.splice(index, 1);
							}
							 
						});
				});
			
			
			
			
			accountSetupEtskFunc.prototype.getPopularPacks = function(adapterName, procedureName, parameters)
			  {
				  serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.dogetPopularPacksetskservice);
			  };
			  accountSetupEtskFunc.prototype.getPopularPacksSuccess =  function(res){
				  $("div").scrollTop(500);
				 // e.stopImmediatePropagation();
				  $("#PopularDropdwnDiv_etsk").empty();				  
				//The following code commented by Suresh   
				//var popularPacksArray=res.popularPacksDetails;
				
				
				  //tataskyPacksSelectedDetails
			//    popularPacksArray=res.popularPacksDetails;
				  popularPacksArrayAll=res.popularPacksDetails;		
				  popularPacksArray=[];
				  popularPacksArray.length=0;
				  popularPacksArrayLang=[];
				  popularPacksArrayGenre=[];
				  popularPacksArrayContent=[];
				  if(applyFilterLang.length > 0 || applyFilterGenre.length > 0 || applyFilterContent.length > 0)
				  {
					if(applyFilterLang.length > 0)
					{
						for(var i = 0; i < popularPacksArrayAll.length; i++)
						{
							if(popularPacksArrayAll[i].LANGUAGE_NAME != null && popularPacksArrayAll[i].LANGUAGE_NAME != "null" && popularPacksArrayAll[i].LANGUAGE_NAME != undefined && popularPacksArrayAll[i].LANGUAGE_NAME != "undefined")
							{
								var splitStringLang = popularPacksArrayAll[i].LANGUAGE_NAME.split(',');
								for (var j = 0; j < splitStringLang.length; j++)
								{
									for(var k=0;k<applyFilterLang.length;k++)
									{
										if (splitStringLang[j] == applyFilterLang[k])
										{
											popularPacksArrayLang.push(popularPacksArrayAll[i]);
											k=applyFilterLang.length;
											j=splitStringLang.length;							
										}
									}		
								}
							}
						}	
					}
					else
					{
						popularPacksArrayLang = popularPacksArrayAll;
					}
					
					if(applyFilterGenre.length > 0)
					{
						for(var i = 0; i < popularPacksArrayLang.length; i++)
						{
							if(popularPacksArrayLang[i].GENRE_NAME != null && popularPacksArrayLang[i].GENRE_NAME != "null" && popularPacksArrayLang[i].GENRE_NAME != undefined && popularPacksArrayLang[i].GENRE_NAME != "undefined")		
							{
	
								//	var splitStringLang = popularPacksArrayAll[i].LANGUAGE_NAME.split(',');
									var splitStringGenre = popularPacksArrayLang[i].GENRE_NAME.split(',');
								//	var splitStringContent = popularPacksArrayAll[i].BOXTYPE.split(',');
									for (var j = 0; j < splitStringGenre.length; j++)
									{
									 for(var k=0;k<applyFilterGenre.length;k++)
									 {
										if (splitStringGenre[j] == applyFilterGenre[k])
											{
												popularPacksArrayGenre.push(popularPacksArrayLang[i]);
												k=applyFilterGenre.length;
												j=splitStringGenre.length;
												
											}
									 }		
									}
							}
						}
					}
					else
					{
						popularPacksArrayGenre= popularPacksArrayLang;
					}

					if(applyFilterContent.length > 0)
					{
						for(var i = 0; i < popularPacksArrayGenre.length; i++)
						{
							if(popularPacksArrayGenre[i].BOXTYPE != null && popularPacksArrayGenre[i].BOXTYPE != "null" && popularPacksArrayGenre[i].BOXTYPE != undefined && popularPacksArrayGenre[i].BOXTYPE != "undefined")
							{
								var splitStringContent = popularPacksArrayGenre[i].BOXTYPE.split(',');
								for (var j = 0; j < splitStringContent.length; j++)
								{
									for(var k=0;k<applyFilterContent.length;k++)
									{
										if (splitStringContent[j].indexOf(applyFilterContent[k])  !== -1)
										{
											popularPacksArrayContent.push(popularPacksArrayGenre[i]);
											k=applyFilterContent.length;
											j=splitStringContent.length;
										}
									}	
								}
							}
						}
					}
					else
					{
						popularPacksArrayContent= popularPacksArrayGenre;
					}
					
					
					popularPacksArray=JSON.parse(JSON.stringify(popularPacksArrayContent));
					popularPacksArrayContent.length=0;
					popularPacksArrayLang.length=0;
					popularPacksArrayGenre.length=0;
					}
				  else
				  {
					popularPacksArray = popularPacksArrayAll;
				  }
				  
						 
			  console.log(popularPacksArray);

		if(popularPacksArray.length >= 1)
		{
				$('#popularPacks_etsk').show();
				$('#popularPacks_etsk #ulAddOnPacks_trai').show();
				$("#TSAccSetUpPackSel_PackDetail_Popular_etsk_UOM").show();
				  popularPacksDiv= $('#PopularDropdwnDiv_etsk');
			
				  var priceObject={};
	//		var tempFilter=$('<ul data-role="listview"  id="dynamichecklistpopularFilter">');
			var tempFilter=$('<div  id="dynamichecklistpopularFilter">');
			/**Filter option code start by Suresh */
			var uomFilterData=["All","Monthly","Quarterly","Semi-Annual","Annual","Bi-Annual"];
			/*var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetNewCust" data-role="controlgroup" data-type="horizontal"><legend><h1>Select Package Duration</h1></legend>';
			for ( var uomFilterLoop = 0; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
				filterFormation+='<input type="radio" name="radio-choice-uomFilterNewCust" id="checkbox-NewCust-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-NewCust-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label>';
				}
				filterFormation=filterFormation+'</fieldset></form>';
			*/
			/*if(window.matchMedia("(max-width: 767px)").matches)
			{
			var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetNewCust" data-role="controlgroup" data-type="horizontal"><legend><h1>Select Package Duration</h1></legend><div><div class="row">';
			for ( var uomFilterLoop = 0; uomFilterLoop < 3; uomFilterLoop++) {
				filterFormation+='<div class="col-4 col-md-4 col-sm-4 col-xs-4"><input type="radio" name="radio-choice-uomFilterNewCust" id="checkbox-NewCust-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-NewCust-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
				}
				filterFormation=filterFormation+'</div><div class="row">';
				for ( var uomFilterLoop = 3; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
					filterFormation+='<div class="col-4 col-md-4 col-sm-4 col-xs-4><input type="radio" name="radio-choice-uomFilterNewCust" id="checkbox-NewCust-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-NewCust-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					}
				filterFormation=filterFormation+'</div></div></fieldset></form>';
			}*/
			if(window.matchMedia("(max-width: 767px)").matches)
			{
				var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetNewCust" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend><div class="container margLeftAdj"><div class="row">';
				for ( var uomFilterLoop = 0; uomFilterLoop < 2; uomFilterLoop++) {
					filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterNewCust" id="checkbox-NewCust-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-NewCust-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
				}
				filterFormation=filterFormation+'</div><div class="row">';
				for ( var uomFilterLoop = 2; uomFilterLoop < 4; uomFilterLoop++) {
					filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterNewCust" id="checkbox-NewCust-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-NewCust-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
				}
				filterFormation=filterFormation+'</div><div class="row">';
				for ( var uomFilterLoop = 4; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
					filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterNewCust" id="checkbox-NewCust-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-NewCust-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
				}	
				filterFormation=filterFormation+'</div></div></fieldset></form>';
			}
			else
			{
				var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetNewCust" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend>';
				for ( var uomFilterLoop = 0; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
						filterFormation+='<input type="radio" name="radio-choice-uomFilterNewCust" id="checkbox-NewCust-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-NewCust-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label>';
					}

				filterFormation=filterFormation+'</fieldset></form>';
			}
			//	var filterFormation = 
			tempFilter.append(filterFormation);


		//insert tempFilter as firstchild of popularPacks_etsk
		
	//	$(tempFilter).insertBefore("#popularPacks_etsk");	
			//			popularPacksDiv.append(tempFilter).trigger("create");
						$("#TSAccSetUpPackSel_PackDetail_Popular_etsk_UOM").empty();
						$("#TSAccSetUpPackSel_PackDetail_Popular_etsk_UOM").append(tempFilter).trigger("create");
					//	$('input:radio[name=radio-choice-uomFilterNewCust]').checkboxradio("refresh");
						$('#checkbox-NewCust-All').prop('checked',true).checkboxradio("refresh");
						
			/**Code Ends */
			//var temp="";
			 temp=$('<ul data-role="listview"  id="dynamichecklistpopular" data-filter="true" background:"blue" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
				  for(var i = 0; i < popularPacksArray.length; i++)
				  {
					  priceObject.siebelName=popularPacksArray[i].SIEBELNAME;
					  priceObject.price=popularPacksArray[i].PRICE;
					  packPriceArray.push(priceObject);
					  
					  priceObject={};
					  
					  var checkBoxId = popularPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
					
					  
					  
						  temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							  + popularPacksArray[i].PRICE+
							  '" name="'
							  + popularPacksArray[i].SIEBELNAME
							  +" - Rs. "
							  +popularPacksArray[i].PRICE
							  + '" data-theme="c" id="Popularpacks-'+checkBoxId+'" title="'
							  + (popularPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							  +'"><label for="Popularpacks-'
							  +checkBoxId+
							  /*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							  '" style="color:black;margin-left:10px;">'
							  +popularPacksArray[i].FRIENDLYNAME
							  +" - Rs. "
							  +popularPacksArray[i].PRICE
							  + (popularPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							  + '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
				  

				  }
			 
				  popularPacksDiv.append(temp);
				$('#PopularDropdwnDiv_etsk').trigger('create');
				  
		}
		else{
			$("#PopularDropdwnDiv_etsk").empty();
			showAlert("alert", Messages.noPackForFilterETSK);
		}	   
				   for(var i = 0; i < popularPacksSelectedDetails.length; i++)
				   {
				   
					   var id = popularPacksSelectedDetails[i].replace(/ /g, "msales");
					   
					  $("#Popularpacks-"+id).prop("checked", true).checkboxradio('refresh');
				  
				   }
				  
			  };

			  accountSetupEtskFunc.prototype.getPopularPacksFailure =  function(res){	
				   /*Code change start by Suresh for Dhamaka Fix starts */
				   	$("#PopularDropdwnDiv_etsk").empty();
					/*Code change start by Suresh for Dhamaka Fix ends */
				   showAlert("error", res.errorMessage);
			   };
			
			
/*Code change start by Suresh starts */
			$(document).on('change', 'input:radio[name=radio-choice-uomFilterNewCust]',function() {
				/*if (this.value == 'allot') {
					alert("Allot");
				 }
					else if (this.value == 'transfer') {
						alert("Transfer");
					}*/
				
			//	alert("radio btn Value" + this.value);
				var priceObject={};
				checkPackFlag = false;
				
			//	filterAppendFunc()
			temp=$('<ul data-role="listview"  id="dynamichecklistpopular" data-filter="true" background:"blue" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
			if(this.value == "All")
			{
				for(var i = 0; i < popularPacksArray.length; i++)
				  { 
					 // console.log(popularPacksArray[i].SIEBELNAME);
					 priceObject.siebelName=popularPacksArray[i].SIEBELNAME;
					  priceObject.price=popularPacksArray[i].PRICE;
					  packPriceArray.push(priceObject);
					  
					  priceObject={};
					  
					  var checkBoxId = popularPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
					
					  
					  
					  temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ popularPacksArray[i].PRICE+
							'" name="'
							+ popularPacksArray[i].SIEBELNAME
							+" - Rs. "
							+popularPacksArray[i].PRICE
							+ '" data-theme="c" id="Popularpacks-'+checkBoxId+'" title="'
							+ (popularPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="Popularpacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+popularPacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+popularPacksArray[i].PRICE
							+ (popularPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
					 checkPackFlag=true;
				 }
				
			}
			else
			{
				for(var i = 0; i < popularPacksArray.length; i++)
				  {
					  if(popularPacksArray[i].DURATION == this.value)
				   { 
					 // console.log(popularPacksArray[i].SIEBELNAME);
					 priceObject.siebelName=popularPacksArray[i].SIEBELNAME;
					  priceObject.price=popularPacksArray[i].PRICE;
					  packPriceArray.push(priceObject);
					  
					  priceObject={};
					  
					  var checkBoxId = popularPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
					
					  
					  
					  temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ popularPacksArray[i].PRICE+
							'" name="'
							+ popularPacksArray[i].SIEBELNAME
							+" - Rs. "
							+popularPacksArray[i].PRICE
							+ '" data-theme="c" id="Popularpacks-'+checkBoxId+'" title="'
							+ (popularPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="Popularpacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+popularPacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+popularPacksArray[i].PRICE
							+ (popularPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
					 checkPackFlag=true;
				   }
							 
				}
			}	
				
				if(!checkPackFlag)
				{
				//	$("#dynamichecklistpopular").remove();
					$("#PopularDropdwnDiv_etsk").empty();
					showAlert("alert", Messages.noPackForFilterETSK);
				}
				else{
				//	$("#dynamichecklistpopular").remove();
					$("#PopularDropdwnDiv_etsk").empty();
					$('#PopularDropdwnDiv_etsk').append(temp);
					$('#PopularDropdwnDiv_etsk').trigger('create');
				}


			});
			   

			/**code ends */

			   $(document).on('change', '#TSAccSetUpPackSel_PackName_Tatasky_etsk', function(){
					
					//$("#addOnPacks_trai").hide();
					 $("#TSAccSetUpPackSel_Save_etsk").hide();
					 $("#TSAccSetUpPackSel_Save_rental_etsk").show();
					boxx=$("#TSAccSetUpDetails_Box_etsk").val();
					tataskyPackCat=$("#TSAccSetUpPackSel_PackName_Tatasky_etsk").val();
				/*	if(boxx==null || boxx=='null' ||boxx=='' || boxx == "Select Box Type")
					{
					
						boxx=boxTypeForRepush;
					}
				else{

					boxx;
				}
				*/
				if(!boxx || boxx=="Select Box Type")
					{
						boxx=boxTypeForRepush;
					}
						if(tataskyPackCat!=""){
							//CR# 29066		
						var parameters = [tataskyPackCat,boxx,offers_etsk_selected,subscriberID];
						//CR# 29066 end
					//var parameters = [tataskyPackCat,boxx];	
					accountSetupEtskObj.getTataskyPacks(configObj.adapter.EAIAdapter, configObj.procedure.dogetTataskyPacksETSK, parameters);
					}
					else if(tataskyPackCat!="Select TataSky Category"){
						$('#tataskyPacks_etsk').hide();
					}
				
					
					$('#TataskyDropdwnDiv_etsk input:checked').each(function() {
					
						
					});
				
					$('#TataskyDropdwnDiv_etsk input:not(:checked)').each(function() {
						
							
							var index = tataskyPacksSelectedDetails.indexOf(this.name);    // <-- Not supported in <IE9
							if (index !== -1) {
								tataskyPacksSelectedDetails.splice(index, 1);
							}

							
						});

				});
			   
			  
			   accountSetupEtskFunc.prototype.getTataskyPacks = function(adapterName, procedureName, parameters)
			   { 
				   serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.dogetTataskyPacksetskservice);
			   };
			   accountSetupEtskFunc.prototype.getTataskyPacksSuccess =  function(res){
				   $("div").scrollTop(700);
				   $("#TataskyDropdwnDiv_etsk").empty();
		//	   	tataskyPacksArray=res.tataskyPacksDetails;
				   //tataskyPacksSelectedDetails

				   tataskyPacksArrayAll=res.tataskyPacksDetails;		
				   tataskyPacksArray=[];
				   tataskyPacksArray.length=0;
				   tataskyPacksArrayLang=[];
				   tataskyPacksArrayGenre=[];
				   tataskyPacksArrayContent=[];
				   if(applyFilterLang.length > 0 || applyFilterGenre.length > 0 || applyFilterContent.length > 0)
				   {
					 if(applyFilterLang.length > 0)
					 {
						 for(var i = 0; i < tataskyPacksArrayAll.length; i++)
						 {
							 if(tataskyPacksArrayAll[i].LANGUAGE_NAME != null && tataskyPacksArrayAll[i].LANGUAGE_NAME != "null" && tataskyPacksArrayAll[i].LANGUAGE_NAME != undefined && tataskyPacksArrayAll[i].LANGUAGE_NAME != "undefined")
							 {
								 var splitStringLang = tataskyPacksArrayAll[i].LANGUAGE_NAME.split(',');
								 for (var j = 0; j < splitStringLang.length; j++)
								 {
									 for(var k=0;k<applyFilterLang.length;k++)
									 {
										 if (splitStringLang[j] == applyFilterLang[k])
										 {
											 tataskyPacksArrayLang.push(tataskyPacksArrayAll[i]);
											 k=applyFilterLang.length;
											 j=splitStringLang.length;							
										 }
									 }		
								 }
							 }
						 }	
					 }
					 else
					 {
						 tataskyPacksArrayLang = tataskyPacksArrayAll;
					 }
					 
					 if(applyFilterGenre.length > 0)
					 {
						 for(var i = 0; i < tataskyPacksArrayLang.length; i++)
						 {
							 if(tataskyPacksArrayLang[i].GENRE_NAME != null && tataskyPacksArrayLang[i].GENRE_NAME != "null" && tataskyPacksArrayLang[i].GENRE_NAME != undefined && tataskyPacksArrayLang[i].GENRE_NAME != "undefined")		
							 {
	 
								 //	var splitStringLang = tataskyPacksArrayAll[i].LANGUAGE_NAME.split(',');
									 var splitStringGenre = tataskyPacksArrayLang[i].GENRE_NAME.split(',');
								 //	var splitStringContent = tataskyPacksArrayAll[i].BOXTYPE.split(',');
									 for (var j = 0; j < splitStringGenre.length; j++)
									 {
									  for(var k=0;k<applyFilterGenre.length;k++)
									  {
										 if (splitStringGenre[j] == applyFilterGenre[k])
											 {
												 tataskyPacksArrayGenre.push(tataskyPacksArrayLang[i]);
												 k=applyFilterGenre.length;
												 j=splitStringGenre.length;
												 
											 }
									  }		
									 }
							 }
						 }
					 }
					 else
					 {
						 tataskyPacksArrayGenre= tataskyPacksArrayLang;
					 }

					 if(applyFilterContent.length > 0)
					 {
						 for(var i = 0; i < tataskyPacksArrayGenre.length; i++)
						 {
							 if(tataskyPacksArrayGenre[i].BOXTYPE != null && tataskyPacksArrayGenre[i].BOXTYPE != "null" && tataskyPacksArrayGenre[i].BOXTYPE != undefined && tataskyPacksArrayGenre[i].BOXTYPE != "undefined")
							 {
								 var splitStringContent = tataskyPacksArrayGenre[i].BOXTYPE.split(',');
								 for (var j = 0; j < splitStringContent.length; j++)
								 {
									 for(var k=0;k<applyFilterContent.length;k++)
									 {
										 if (splitStringContent[j].indexOf(applyFilterContent[k])  !== -1)
										 {
											 tataskyPacksArrayContent.push(tataskyPacksArrayGenre[i]);
											 k=applyFilterContent.length;
											 j=splitStringContent.length;
										 }
									 }	
								 }
							 }
						 }
					 }
					 else
					 {
						 tataskyPacksArrayContent= tataskyPacksArrayGenre;
					 }
					 
					 
					 tataskyPacksArray=JSON.parse(JSON.stringify(tataskyPacksArrayContent));
					 tataskyPacksArrayContent.length=0;
					 tataskyPacksArrayLang.length=0;
					 tataskyPacksArrayGenre.length=0;
					 }
				   else
				   {
					 tataskyPacksArray = tataskyPacksArrayAll;
				   }
				   
						  
			   console.log(tataskyPacksArray);
			   
			if(tataskyPacksArray.length >= 1)
			{
				$('#tataskyPacks_etsk').show();
				$('#tataskyPacks_etsk #ulAddOnPacks_trai').show();
				$("#TSAccSetUpPackSel_PackDetail_Tatasky_etsk_UOM").show();
				tataskyPacksDiv= $('#TataskyDropdwnDiv_etsk');
				var priceObject={};
				//		var tempFilter=$('<ul data-role="listview"  id="dynamichecklisttataskyFilter">');
				var tempFilter=$('<div  id="dynamichecklisttataskyFilter">');
				   /**Filter option code start by Suresh */
				   var uomFilterData=["All","Monthly","Quarterly","Semi-Annual","Annual","Bi-Annual"];
				if(window.matchMedia("(max-width: 767px)").matches)
				{
					   var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetTataBouq" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend><div class="container margLeftAdj"><div class="row">';
					   for ( var uomFilterLoop = 0; uomFilterLoop < 2; uomFilterLoop++) {
						   filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterTataBouq" id="checkbox-TataBouq-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-TataBouq-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					   }
					   filterFormation=filterFormation+'</div><div class="row">';
					   for ( var uomFilterLoop = 2; uomFilterLoop < 4; uomFilterLoop++) {
						   filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterTataBouq" id="checkbox-TataBouq-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-TataBouq-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					   }
					   filterFormation=filterFormation+'</div><div class="row">';
					   for ( var uomFilterLoop = 4; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
						   filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterTataBouq" id="checkbox-TataBouq-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-TataBouq-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					   }	
					   filterFormation=filterFormation+'</div></div></fieldset></form>';
				}
				else
				{
					var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetTataBouq" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend>';
					for ( var uomFilterLoop = 0; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
						filterFormation+='<input type="radio" name="radio-choice-uomFilterTataBouq" id="checkbox-TataBouq-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-TataBouq-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label>';
					}
					filterFormation=filterFormation+'</fieldset></form>';
				}

				
			   //	var filterFormation = 
			   tempFilter.append(filterFormation);
					
			   
								  
						//	   tataskyPacksDiv.append(tempFilter).trigger("create");
								$("#TSAccSetUpPackSel_PackDetail_Tatasky_etsk_UOM").empty();
								$("#TSAccSetUpPackSel_PackDetail_Tatasky_etsk_UOM").append(tempFilter).trigger("create");	
						//	   $('input:radio[name=radio-choice-uomFilterTataBouq]').checkboxradio("refresh");
						$('#checkbox-TataBouq-All').prop('checked',true).checkboxradio("refresh");			  
				   /**Code Ends */   
			   
				   var temp=$('<ul data-role="listview"  id="dynamichecklisttatasky" data-filter="true" background:"blue" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
				   //var temp="";
				   for(var i = 0; i < tataskyPacksArray.length; i++)
				   {
					   priceObject.siebelName=tataskyPacksArray[i].SIEBELNAME;
						 priceObject.price=tataskyPacksArray[i].PRICE;
						 packPriceArray.push(priceObject);
						 //alert("packPriceArray"+JSON.stringify(packPriceArray));
						 priceObject={};
					   
					   var checkBoxId = tataskyPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
				   
					   
					   
					   
					   temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ tataskyPacksArray[i].PRICE+
							'" name="'
							+ tataskyPacksArray[i].SIEBELNAME
							+" - Rs. "
							+tataskyPacksArray[i].PRICE
							+ '" data-theme="c" id="Tataskypacks-'+checkBoxId+'" title="'
							+ (tataskyPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="Tataskypacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+tataskyPacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+tataskyPacksArray[i].PRICE
							+ (tataskyPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
					   

				   }
			  
				   tataskyPacksDiv.append(temp);
				   
					$('#TataskyDropdwnDiv_etsk').trigger('create');
				
			}	   
			else{
				$('#TataskyDropdwnDiv_etsk').empty();
				showAlert("alert", Messages.noPackForFilterETSK);
			}
					for(var i = 0; i < tataskyPacksSelectedDetails.length; i++)
					{
					 
						var id = tataskyPacksSelectedDetails[i].replace(/ /g, "msales");
						
					   $("#Tataskypacks-"+id).prop("checked", true).checkboxradio('refresh');
						
					}
			   };

			   accountSetupEtskFunc.prototype.getTataskyPacksFailure =  function(res){	
					
					showAlert("error", res.errorMessage);
				};
			   
			 /**Copy the code here for TataSkyBouquet checking */  
		/*		
			 $(document).on('change', 'input:radio[name=radio-choice-uomFilterTataBouq]',function() {
				alert("uomFilterTataBouq "+ this.value);
			 });

			 $(document).on('change', 'input:radio[name=radio-choice-genreFilterTataBouq]',function() {
				alert("genreFilterTataBouq "+ this.value);
			 });

			 $(document).on('change', 'input:radio[name=radio-choice-langFilterTataBouq]',function() {
				alert("langFilterTataBouq "+ this.value);
			 });

			 $(document).on('change', 'input:radio[name=radio-choice-contentFilterTataBouq]',function() {
				alert("contentFilterTataBouq "+ this.value);
			 });
		*/
			 /**Code ends here */
			/*Code change start by Suresh --- starts for TataSkyBouquet */

				
				$(document).on('change', 'input:radio[name=radio-choice-uomFilterTataBouq]',function() {
					/*if (this.value == 'allot') {
						alert("Allot");
					 }
						else if (this.value == 'transfer') {
							alert("Transfer");
						}*/
					
				//	alert("radio btn Value" + this.value);
					var priceObject={};
					checkPackFlag = false;
					
				//	filterAppendFunc()
				temp=$('<ul data-role="listview"  id="dynamichecklisttatasky" background:"blue" data-filter="true" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
				if(this.value == "All")
				{
					for(var i = 0; i < tataskyPacksArray.length; i++)
					{
						 // console.log(tataskyPacksArray[i].SIEBELNAME);
						 priceObject.siebelName=tataskyPacksArray[i].SIEBELNAME;
						  priceObject.price=tataskyPacksArray[i].PRICE;
						  packPriceArray.push(priceObject);
						  
						  priceObject={};
						  
						  var checkBoxId = tataskyPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
					   
							
						  temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ tataskyPacksArray[i].PRICE+
							'" name="'
							+ tataskyPacksArray[i].SIEBELNAME
							+" - Rs. "
							+tataskyPacksArray[i].PRICE
							+ '" data-theme="c" id="Tataskypacks-'+checkBoxId+'" title="'
							+ (tataskyPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="Tataskypacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+tataskyPacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+tataskyPacksArray[i].PRICE
							+ (tataskyPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
						 checkPackFlag=true;
					}
				}
				else
				{
					for(var i = 0; i < tataskyPacksArray.length; i++)
					  {
						  if(tataskyPacksArray[i].DURATION == this.value)
					   { 
						 // console.log(tataskyPacksArray[i].SIEBELNAME);
						 priceObject.siebelName=tataskyPacksArray[i].SIEBELNAME;
						  priceObject.price=tataskyPacksArray[i].PRICE;
						  packPriceArray.push(priceObject);
						  
						  priceObject={};
						  
						  var checkBoxId = tataskyPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
					   
						   
						   
						   
						  temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ tataskyPacksArray[i].PRICE+
							'" name="'
							+ tataskyPacksArray[i].SIEBELNAME
							+" - Rs. "
							+tataskyPacksArray[i].PRICE
							+ '" data-theme="c" id="Tataskypacks-'+checkBoxId+'" title="'
							+ (tataskyPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="Tataskypacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+tataskyPacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+tataskyPacksArray[i].PRICE
							+ (tataskyPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
						 checkPackFlag=true;
					   }
								 
					}	
				}	
					  
					if(!checkPackFlag)
					{
					//	$("#dynamichecklisttatasky").remove();
						$('#TataskyDropdwnDiv_etsk').empty();
						showAlert("alert", Messages.noPackForFilterETSK);
					}
					else{
					//	$("#dynamichecklisttatasky").remove();
						$('#TataskyDropdwnDiv_etsk').empty();
						$('#TataskyDropdwnDiv_etsk').append(temp);
						$('#TataskyDropdwnDiv_etsk').trigger('create');
					}


				});
				   
				

			/**Code ends here */
			   
				$(document).on('change', '#TSAccSetUpPackSel_PackName_Broadcast_etsk', function(){
					
					
					 $("#TSAccSetUpPackSel_Save_etsk").hide();
					 $("#TSAccSetUpPackSel_Save_rental_etsk").show();
					boxx=$("#TSAccSetUpDetails_Box_etsk").val();
					broadcastPackCat=$("#TSAccSetUpPackSel_PackName_Broadcast_etsk").val();
				/*	if(boxx!=null || boxx != "Select Box Type")
					{
					boxx;
					}
				else{
					boxx=boxTypeForRepush;
				}
				*/
			   if(!boxx || boxx=="Select Box Type")
			   {
				   boxx=boxTypeForRepush;
			   }
					
						if(broadcastPackCat!=""){
							//CR# 29066		
						var parameters = [broadcastPackCat,boxx,offers_etsk_selected,subscriberID];
						//CR# 29066 end
					//var parameters = [broadcastPackCat,boxx];	
					accountSetupEtskObj.getBroadcastPacks(configObj.adapter.EAIAdapter, configObj.procedure.dogetBroadcastPacksETSK, parameters);
					}
					
						else {
						$('#broadcastPacks_etsk').hide();
					}
					
					$('#BroadcastDropdwnDiv_etsk input:checked').each(function() {
						
							
							broadcastPacksSelectedDetails.push(this.name);
							
							
						});
						
						$('#BroadcastDropdwnDiv_etsk input:not(:checked)').each(function() {
								
								var index = broadcastPacksSelectedDetails.indexOf(this.name);    
								if (index !== -1) {
									broadcastPacksSelectedDetails.splice(index, 1);
								}
								 
							});
					
				});
			   
				accountSetupEtskFunc.prototype.getBroadcastPacks = function(adapterName, procedureName, parameters)
				{
					serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.dogetBroadcastPacksetskservice);
				};
				accountSetupEtskFunc.prototype.getBroadcastPacksSuccess =  function(res){
					$("div").scrollTop(900);
					$("#BroadcastDropdwnDiv_etsk").empty();
					$("#TSAccSetUpPackSel_Save_rental_etsk").show();
			   
			//	broadcastPacksArray=res.broadcastPacksDetails;
									
				broadcastPacksArrayAll=res.broadcastPacksDetails;		
				broadcastPacksArray=[];
				broadcastPacksArray.length=0;
				broadcastPacksArrayLang=[];
				broadcastPacksArrayGenre=[];
				broadcastPacksArrayContent=[];
				if(applyFilterLang.length > 0 || applyFilterGenre.length > 0 || applyFilterContent.length > 0)
				{
				  if(applyFilterLang.length > 0)
				  {
					  for(var i = 0; i < broadcastPacksArrayAll.length; i++)
					  {
						  if(broadcastPacksArrayAll[i].LANGUAGE_NAME != null && broadcastPacksArrayAll[i].LANGUAGE_NAME != "null" && broadcastPacksArrayAll[i].LANGUAGE_NAME != undefined && broadcastPacksArrayAll[i].LANGUAGE_NAME != "undefined")
						  {
							  var splitStringLang = broadcastPacksArrayAll[i].LANGUAGE_NAME.split(',');
							  for (var j = 0; j < splitStringLang.length; j++)
							  {
								  for(var k=0;k<applyFilterLang.length;k++)
								  {
									  if (splitStringLang[j] == applyFilterLang[k])
									  {
										  broadcastPacksArrayLang.push(broadcastPacksArrayAll[i]);
										  k=applyFilterLang.length;
										  j=splitStringLang.length;							
									  }
								  }		
							  }
						  }
					  }	
				  }
				  else
				  {
					  broadcastPacksArrayLang = broadcastPacksArrayAll;
				  }
				  
				  if(applyFilterGenre.length > 0)
				  {
					  for(var i = 0; i < broadcastPacksArrayLang.length; i++)
					  {
						  if(broadcastPacksArrayLang[i].GENRE_NAME != null && broadcastPacksArrayLang[i].GENRE_NAME != "null" && broadcastPacksArrayLang[i].GENRE_NAME != undefined && broadcastPacksArrayLang[i].GENRE_NAME != "undefined")		
						  {
				
							  //	var splitStringLang = broadcastPacksArrayAll[i].LANGUAGE_NAME.split(',');
								  var splitStringGenre = broadcastPacksArrayLang[i].GENRE_NAME.split(',');
							  //	var splitStringContent = broadcastPacksArrayAll[i].BOXTYPE.split(',');
								  for (var j = 0; j < splitStringGenre.length; j++)
								  {
								   for(var k=0;k<applyFilterGenre.length;k++)
								   {
									  if (splitStringGenre[j] == applyFilterGenre[k])
										  {
											  broadcastPacksArrayGenre.push(broadcastPacksArrayLang[i]);
											  k=applyFilterGenre.length;
											  j=splitStringGenre.length;
											  
										  }
								   }		
								  }
						  }
					  }
				  }
				  else
				  {
					  broadcastPacksArrayGenre= broadcastPacksArrayLang;
				  }
				
				  if(applyFilterContent.length > 0)
				  {
					  for(var i = 0; i < broadcastPacksArrayGenre.length; i++)
					  {
						  if(broadcastPacksArrayGenre[i].BOXTYPE != null && broadcastPacksArrayGenre[i].BOXTYPE != "null" && broadcastPacksArrayGenre[i].BOXTYPE != undefined && broadcastPacksArrayGenre[i].BOXTYPE != "undefined")
						  {
							  var splitStringContent = broadcastPacksArrayGenre[i].BOXTYPE.split(',');
							  for (var j = 0; j < splitStringContent.length; j++)
							  {
								  for(var k=0;k<applyFilterContent.length;k++)
								  {
									  if (splitStringContent[j].indexOf(applyFilterContent[k])  !== -1)
									  {
										  broadcastPacksArrayContent.push(broadcastPacksArrayGenre[i]);
										  k=applyFilterContent.length;
										  j=splitStringContent.length;
									  }
								  }	
							  }
						  }
					  }
				  }
				  else
				  {
					  broadcastPacksArrayContent= broadcastPacksArrayGenre;
				  }
				  
				  
				  broadcastPacksArray=JSON.parse(JSON.stringify(broadcastPacksArrayContent));
				  broadcastPacksArrayContent.length=0;
				  broadcastPacksArrayLang.length=0;
				  broadcastPacksArrayGenre.length=0;
				  }
				else
				{
				  broadcastPacksArray = broadcastPacksArrayAll;
				}
											   
				console.log(broadcastPacksArray);
				
				if(broadcastPacksArray.length >=1)
				{
					$('#broadcastPacks_etsk').show();
					$('#broadcastPacks_etsk #ulAddOnPacks_trai').show();
					$("#TSAccSetUpPackSel_PackDetail_Broadcast_etsk_UOM").show();
						var priceObject={};
						broadcastPacksDiv= $('#BroadcastDropdwnDiv_etsk');
					
				   
			//		var tempFilter=$('<ul data-role="listview"  id="dynamichecklistbroadcastFilter">');
					var tempFilter=$('<div id="dynamichecklistbroadcastFilter">');
					/**Filter option code start by Suresh */
					var uomFilterData=["All","Monthly","Quarterly","Semi-Annual","Annual","Bi-Annual"];
					if(window.matchMedia("(max-width: 767px)").matches)
					{
					   var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetBroadCast" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend><div class="container margLeftAdj"><div class="row">';
					   for ( var uomFilterLoop = 0; uomFilterLoop < 2; uomFilterLoop++) {
						   filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterBroadCast" id="checkbox-BroadCast-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-BroadCast-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					   }
					   filterFormation=filterFormation+'</div><div class="row">';
					   for ( var uomFilterLoop = 2; uomFilterLoop < 4; uomFilterLoop++) {
						   filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterBroadCast" id="checkbox-BroadCast-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-BroadCast-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					   }
					   filterFormation=filterFormation+'</div><div class="row">';
					   for ( var uomFilterLoop = 4; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
						   filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterBroadCast" id="checkbox-BroadCast-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-BroadCast-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					   }	
					   filterFormation=filterFormation+'</div></div></fieldset></form>';
					}
					else
					{
						var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetBroadCast" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend>';
						for ( var uomFilterLoop = 0; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
							filterFormation+='<input type="radio" name="radio-choice-uomFilterBroadCast" id="checkbox-BroadCast-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-BroadCast-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label>';
						}
						filterFormation=filterFormation+'</fieldset></form>';
					}
					
					//	var filterFormation = 
					tempFilter.append(filterFormation);


					
								
					//			broadcastPacksDiv.append(tempFilter);
					$("#TSAccSetUpPackSel_PackDetail_Broadcast_etsk_UOM").empty();
					$("#TSAccSetUpPackSel_PackDetail_Broadcast_etsk_UOM").append(tempFilter).trigger("create");	
					/**Code Ends */   
					$('#checkbox-BroadCast-All').prop('checked',true).checkboxradio("refresh");

					var temp=$('<ul data-role="listview"  id="dynamichecklistbroadcast" data-filter="true" background:"blue" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
					   for(var i = 0; i < broadcastPacksArray.length; i++)
					   {
						   priceObject.siebelName=broadcastPacksArray[i].SIEBELNAME;
							 priceObject.price=broadcastPacksArray[i].PRICE;
							 packPriceArray.push(priceObject);
							 
							 priceObject={};
						 
						   
						   var checkBoxId = broadcastPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
						   
						   temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
								+ broadcastPacksArray[i].PRICE+
								'" name="'
								+ broadcastPacksArray[i].SIEBELNAME
								+" - Rs. "
								+broadcastPacksArray[i].PRICE
								+ '" data-theme="c" id="BroadcastPacks-'+checkBoxId+'" title="'
								+ (broadcastPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
								+'"><label for="BroadcastPacks-'
								+checkBoxId+
								/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
								'" style="color:black;margin-left:10px;">'
								+broadcastPacksArray[i].FRIENDLYNAME
								+" - Rs. "
								+broadcastPacksArray[i].PRICE
								+ (broadcastPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
								+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');

					   }
					   broadcastPacksDiv.append(temp);
					$('#BroadcastDropdwnDiv_etsk').trigger('create');
					
				}
				else{
					$('#BroadcastDropdwnDiv_etsk').empty();
					showAlert("alert", Messages.noPackForFilterETSK);
				}	
						for(var i = 0; i < broadcastPacksSelectedDetails.length; i++)
						   {
						   
							   
							   var id = broadcastPacksSelectedDetails[i].replace(/ /g, "msales");
							   
							   $("#BroadcastPacks-"+id).prop("checked", true).checkboxradio('refresh');
						   }
					
					
				};
				accountSetupEtskFunc.prototype.getBroadcastPacksFailure =  function(res){	
					 
					 showAlert("error", res.errorMessage);
				 };	
				 
				 
				/*Code change start by Suresh starts */
			$(document).on('change', 'input:radio[name=radio-choice-uomFilterBroadCast]',function() {
				/*if (this.value == 'allot') {
					alert("Allot");
				 }
					else if (this.value == 'transfer') {
						alert("Transfer");
					}*/
				
			//	alert("radio btn Value" + this.value);
				var priceObject={};
				checkPackFlag = false;
				
			//	filterAppendFunc()
			temp=$('<ul data-role="listview"  id="dynamichecklistbroadcast" background:"blue" data-filter="true" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
			if(this.value == "All")
			{
				for(var i = 0; i < broadcastPacksArray.length; i++)
				  {
					// console.log(broadcastPacksArray[i].SIEBELNAME);
					priceObject.siebelName=broadcastPacksArray[i].SIEBELNAME;
					  priceObject.price=broadcastPacksArray[i].PRICE;
					  packPriceArray.push(priceObject);
					  
					  priceObject={};			
					var checkBoxId = broadcastPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
						   
					temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ broadcastPacksArray[i].PRICE+
							'" name="'
							+ broadcastPacksArray[i].SIEBELNAME
							+" - Rs. "
							+broadcastPacksArray[i].PRICE
							+ '" data-theme="c" id="BroadcastPacks-'+checkBoxId+'" title="'
							+ (broadcastPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="BroadcastPacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+broadcastPacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+broadcastPacksArray[i].PRICE
							+ (broadcastPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');

					 checkPackFlag=true;
				}	
			}
			else
			{
				for(var i = 0; i < broadcastPacksArray.length; i++)
				  {
				   if(broadcastPacksArray[i].DURATION == this.value)
				   { 
					 // console.log(broadcastPacksArray[i].SIEBELNAME);
					priceObject.siebelName=broadcastPacksArray[i].SIEBELNAME;
					  priceObject.price=broadcastPacksArray[i].PRICE;
					  packPriceArray.push(priceObject);
					  
					  priceObject={};			
					var checkBoxId = broadcastPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
						   
					temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ broadcastPacksArray[i].PRICE+
							'" name="'
							+ broadcastPacksArray[i].SIEBELNAME
							+" - Rs. "
							+broadcastPacksArray[i].PRICE
							+ '" data-theme="c" id="BroadcastPacks-'+checkBoxId+'" title="'
							+ (broadcastPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="BroadcastPacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+broadcastPacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+broadcastPacksArray[i].PRICE
							+ (broadcastPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');

					 checkPackFlag=true;
				   }
				}
			}	
				  
				if(!checkPackFlag)
				{
				//	$("#dynamichecklistbroadcast").remove();
					$('#BroadcastDropdwnDiv_etsk').empty();
					showAlert("alert", Messages.noPackForFilterETSK);
				}
				else{
				//	$("#dynamichecklistbroadcast").remove();
					$('#BroadcastDropdwnDiv_etsk').empty();
					$('#BroadcastDropdwnDiv_etsk').append(temp);
					$('#BroadcastDropdwnDiv_etsk').trigger('create');
				}


			});
			
			/**code ends */ 
			
			
				 $(document).on('change', '#TSAccSetUpPackSel_PackName_Alacarte_etsk', function(){
								 
					
					 $("#TSAccSetUpPackSel_Save_etsk").hide();
					 $("#TSAccSetUpPackSel_Save_rental_etsk").show();
					   boxx=$("#TSAccSetUpDetails_Box_etsk").val();
				   /*	if(boxx!=null || boxx != "Select Box Type")
						   {
						   boxx;
						   }
					   else{
						   boxx=boxTypeForRepush;
						   
					   }
				   */
				  if(!boxx || boxx=="Select Box Type")
				  {
					  boxx=boxTypeForRepush;
				  }
				   alacartePackCat=$("#TSAccSetUpPackSel_PackName_Alacarte_etsk").val();
					   //alert("boxx"+boxx);
					   //if(alacartePackCat!="Select Alacarte Category"){
						   if(alacartePackCat!=""){
							   //CR# 29066		
						var parameters = [alacartePackCat,boxx,offers_etsk_selected,subscriberID];
						//CR# 29066 end
				   //	var parameters = [alacartePackCat,boxx];	
					   accountSetupEtskObj.getAlacartePacks(configObj.adapter.EAIAdapter, configObj.procedure.dogetAlacartePacksETSK, parameters);
					   }
					   else {
						   $('#alacartePacks_etsk').hide();
					   }
			   $('#AlacarteDropdwnDiv_etsk input:checked').each(function() {
						   
					   
						   alacartePacksSelectedDetails.push(this.name);
				   
					   });
					   //$("input:checkbox:not(:checked)")
					   $('#AlacarteDropdwnDiv_etsk input:not(:checked)').each(function() {
							   
							   var index = alacartePacksSelectedDetails.indexOf(this.name);    
							   if (index !== -1) {
								   alacartePacksSelectedDetails.splice(index, 1);
							   }
								//alert("unchecked"+JSON.stringify(alacartePacksSelectedDetails));
						   });
				   });
				/*Binge plus  payable cr starts*/
				 
			
				 $(document).on('change', '#TSAccSetUpPackSel_PackName_Bingeplus_etsk', function(){
								 
					
					$("#TSAccSetUpPackSel_Save_etsk").hide();
					$("#TSAccSetUpPackSel_Save_rental_etsk").show();
					  boxx=$("#TSAccSetUpDetails_Box_etsk").val();
				  /*	if(boxx!=null || boxx != "Select Box Type")
						  {
						  boxx;
						  }
					  else{
						  boxx=boxTypeForRepush;
						  
					  }
				  */
				 if(!boxx || boxx=="Select Box Type")
				 {
					 boxx=boxTypeForRepush;
				 }
				  bingeplusPackCat=$("#TSAccSetUpPackSel_PackName_Bingeplus_etsk").val();
					  //alert("boxx"+boxx);
					  //if(alacartePackCat!="Select Alacarte Category"){
						  if(bingeplusPackCat =="Binge Plus"){
							  //CR# 29066		
					   var parameters = [bingeplusPackCat,'Android',offers_etsk_selected,subscriberID];
					   //CR# 29066 end
				  //	var parameters = [alacartePackCat,boxx];	
					  accountSetupEtskObj.getBingeplusPacks(configObj.adapter.EAIAdapter, configObj.procedure.dogetBingeplusPacksETSK, parameters);
					  }
					  else {
						  $('#bingePacksplus_etsk').hide();
					  }
			  $('#BingeplusDropdwnDiv_etsk input:checked').each(function() {
						  
					  
						  bingeplusPacksSelectedDetails.push(this.name);
				  
					  });
					  //$("input:checkbox:not(:checked)")
					  $('#BingeplusDropdwnDiv_etsk input:not(:checked)').each(function() {
							  
							  var index = bingeplusPacksSelectedDetails.indexOf(this.name);    
							  if (index !== -1) {
								bingeplusPacksSelectedDetails.splice(index, 1);
							  }
							   //alert("unchecked"+JSON.stringify(alacartePacksSelectedDetails));
						  });
				  });
				  accountSetupEtskFunc.prototype.getBingeplusPacks = function(adapterName, procedureName, parameters)
				 {
					 serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.dogetBingeplusPacksetskservice);
				 };
				 accountSetupEtskFunc.prototype.getBingeplusPacksSuccess =  function(res){
					$("div").scrollTop(1100);
					$("#BingeplusDropdwnDiv_etsk").empty();
			   //	alacartePacksArray=res.alacartePacksDetails;
				   
				 BingeplusPacksArrayAll=res.bingeplusPacksDetails;		
				 BingeplusPacksArray=[];
				 BingeplusPacksArray.length=0;
				 BingeplusPacksArrayLang=[];
				 BingeplusPacksArrayGenre=[];
				 BingeplusPacksArrayContent=[];
				 
				 if(applyFilterLang.length > 0 || applyFilterGenre.length > 0 || applyFilterContent.length > 0)
				 {
				   if(applyFilterLang.length > 0)
				   {
					   for(var i = 0; i < BingeplusPacksArrayAll.length; i++)
					   {
						   if(BingeplusPacksArrayAll[i].LANGUAGE_NAME != null && BingeplusPacksArrayAll[i].LANGUAGE_NAME != "null" && BingeplusPacksArrayAll[i].LANGUAGE_NAME != undefined && BingeplusPacksArrayAll[i].LANGUAGE_NAME != "undefined")
						   {
							   var splitStringLang = BingeplusPacksArrayAll[i].LANGUAGE_NAME.split(',');
							   for (var j = 0; j < splitStringLang.length; j++)
							   {
								   for(var k=0;k<applyFilterLang.length;k++)
								   {
									   if (splitStringLang[j] == applyFilterLang[k])
									   {
										   BingeplussPacksArrayLangPacksArrayLang.push(BingeplusPacksArrayAll[i]);
										   k=applyFilterLang.length;
										   j=splitStringLang.length;							
									   }
								   }		
							   }
						   }
					   }	
				   }
				   else
				   {
					   BingeplusPacksArrayLang = BingeplusPacksArrayAll;
				   }
				   
				   if(applyFilterGenre.length > 0)
				   {
					   for(var i = 0; i < BingeplusPacksArrayLang.length; i++)
					   {
						   if(BingeplusPacksArrayLang[i].GENRE_NAME != null && BingeplusPacksArrayLang[i].GENRE_NAME != "null" && BingeplusPacksArrayLang[i].GENRE_NAME != undefined && BingeplusPacksArrayLang[i].GENRE_NAME != "undefined")		
						   {
   
							   //	var splitStringLang = alacartePacksArrayAll[i].LANGUAGE_NAME.split(',');
								   var splitStringGenre = BingeplusPacksArrayLang[i].GENRE_NAME.split(',');
							   //	var splitStringContent = alacartePacksArrayAll[i].BOXTYPE.split(',');
								   for (var j = 0; j < splitStringGenre.length; j++)
								   {
									for(var k=0;k<applyFilterGenre.length;k++)
									{
									   if (splitStringGenre[j] == applyFilterGenre[k])
										   {
											   alacartePacksArrayGenre.push(BingeplusPacksArrayLang[i]);
											   k=applyFilterGenre.length;
											   j=splitStringGenre.length;
											   
										   }
									}		
								   }
						   }
					   }
				   }
				   else
				   {
					BingeplusPacksArrayGenre= BingeplusPacksArrayLang;
				   }

				   if(applyFilterContent.length > 0)
				   {
					   for(var i = 0; i < BingeplusPacksArrayGenre.length; i++)
					   {
						   if(BingeplusPacksArrayGenre[i].BOXTYPE != null && BingeplusPacksArrayGenre[i].BOXTYPE != "null" && BingeplusPacksArrayGenre[i].BOXTYPE != undefined && BingeplusPacksArrayGenre[i].BOXTYPE != "undefined")
						   {
							   var splitStringContent = BingeplusPacksArrayGenre[i].BOXTYPE.split(',');
							   for (var j = 0; j < splitStringContent.length; j++)
							   {
								   for(var k=0;k<applyFilterContent.length;k++)
								   {
									   if (splitStringContent[j].indexOf(applyFilterContent[k])  !== -1)
									   {
										BingeplusPacksArrayContent.push(BingeplusPacksArrayGenre[i]);
										   k=applyFilterContent.length;
										   j=splitStringContent.length;
									   }
								   }	
							   }
						   }
					   }
				   }
				   else
				   {
					BingeplusPacksArrayContent= BingeplusPacksArrayGenre;
				   }
				   
				   
				   BingeplusPacksArrayPacksArray=JSON.parse(JSON.stringify(BingeplusPacksArrayContent));
				   BingeplusPacksArrayContent.length=0;
				   BingeplusPacksArrayLangPacksArrayLang.length=0;
				   BingeplusPacksArrayGenrePacksArrayGenre.length=0;
				   }
				 else
				 {
				   BingeplusPacksArray = BingeplusPacksArrayAll;
				 }
												  
				 console.log(BingeplusPacksArray);	

			   

		   if(BingeplusPacksArray.length >= 1)
		   {
			   $('#bingePacksplus_etsk').show();
			   $('#bingePacksplus_etsk #ulAddOnPacks_trai').show();
			   $("#TSAccSetUpPackSel_PackDetail_Bingeplus_etsk_UOM").show();
			   BingeplusPacksDiv= $('#BingeplusDropdwnDiv_etsk');
			   var priceObject={};
			   
			  var tempFilter=$('<div id="dynamichecklistalacarteFilter">');
	  
			  /**Filter option code start by Suresh */
			  var uomFilterData=["All","Monthly","Semi-Annual","Annual"];
			  if(window.matchMedia("(max-width: 767px)").matches)
			   {
					  var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetBingeplus" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend><div class="container margLeftAdj"><div class="row">';
					  for ( var uomFilterLoop = 0; uomFilterLoop < 2; uomFilterLoop++) {
						  filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterBingeplus" id="checkbox-Bingeplus-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-Bingeplus-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					  }
					  filterFormation=filterFormation+'</div><div class="row">';
					  for ( var uomFilterLoop = 2; uomFilterLoop < 4; uomFilterLoop++) {
						  filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterBingeplus" id="checkbox-Bingeplus-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-Bingeplus-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					  }
					  filterFormation=filterFormation+'</div><div class="row">';
					  for ( var uomFilterLoop = 4; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
						  filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterBingeplus" id="checkbox-Bingeplus-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-Bingeplus-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					  }	
					  filterFormation=filterFormation+'</div></div></fieldset></form>';
			   }
			   else
			   {
				   var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetBingeplus" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend>';
					 for ( var uomFilterLoop = 0; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
						  filterFormation+='<input type="radio" name="radio-choice-uomFilterBingeplus" id="checkbox-Bingeplus-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-Bingeplus-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label>';
					  }
					  filterFormation=filterFormation+'</fieldset></form>';
			   }
			  
						  //	var filterFormation = 
			   tempFilter.append(filterFormation);


			   // alacartePacksDiv.append(tempFilter);
			   /**Code Ends */   
			   $("#TSAccSetUpPackSel_PackDetail_Bingeplus_etsk_UOM").empty();
			   $("#TSAccSetUpPackSel_PackDetail_Bingeplus_etsk_UOM").append(tempFilter).trigger("create");	
			   $('#checkbox-Bingeplus-All').prop('checked',true).checkboxradio("refresh");
			   var temp=$('<ul data-role="listview"  id="dynamichecklistBingeplus" data-filter="true" background:"blue" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
				   
			  for(var i = 0; i < BingeplusPacksArray.length; i++)
			   {
				   
				   priceObject.siebelName=BingeplusPacksArray[i].SIEBELNAME;
				   priceObject.price=BingeplusPacksArray[i].PRICE;
				   packPriceArray.push(priceObject);	
				   priceObject={};
				   var checkBoxId = BingeplusPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
			   
				   temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
						   + BingeplusPacksArray[i].PRICE+
						   '" name="'
						   + BingeplusPacksArray[i].SIEBELNAME
						   +" - Rs. "
						   +BingeplusPacksArray[i].PRICE
						   + '" data-theme="c" id="Bingepluspacks-'+checkBoxId+'" title="'
						   + (BingeplusPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
						   +'"><label for="Bingepluspacks-'
						   +checkBoxId+
						   /*+ paidRegionalPackageArray[i].SIEBELNAME+*/
						   '" style="color:black;margin-left:10px;">'
						   +BingeplusPacksArray[i].FRIENDLYNAME
						   +" - Rs. "
						   +BingeplusPacksArray[i].PRICE
						   + (BingeplusPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
						   + '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
			   }
			   
			   BingeplusPacksDiv.append(temp);
			   
				$('#BingeplusDropdwnDiv_etsk').trigger('create');
		   }		 
		   else{
			   $('#BingeplusDropdwnDiv_etsk').empty();
			   showAlert("alert", Messages.noPackForFilterETSK);
		   }   
					 for(var i = 0; i < bingeplusPacksSelectedDetails.length; i++)
					 {
					  
					 
						 var id = bingeplusPacksSelectedDetails[i].replace(/ /g, "msales");
						 
					
						$("#Bingepluspacks-"+id).prop("checked", true).checkboxradio('refresh');
						 
						 
					 }

					 //code here


				};

				accountSetupEtskFunc.prototype.getBingeplusPacksFailure =  function(res){	
					  
					showAlert("error", res.errorMessage);
				};
				/*Binge plus  payable cr ends*/
				accountSetupEtskFunc.prototype.getAlacartePacks = function(adapterName, procedureName, parameters)
				 {
					 serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.dogetAlacartePacksetskservice);
				 };

				 accountSetupEtskFunc.prototype.getAlacartePacksSuccess =  function(res){
					 $("div").scrollTop(1100);
					 $("#AlacarteDropdwnDiv_etsk").empty();
				//	alacartePacksArray=res.alacartePacksDetails;
					
				  alacartePacksArrayAll=res.alacartePacksDetails;		
				  alacartePacksArray=[];
				  alacartePacksArray.length=0;
				  alacartePacksArrayLang=[];
				  alacartePacksArrayGenre=[];
				  alacartePacksArrayContent=[];
				  
				  if(applyFilterLang.length > 0 || applyFilterGenre.length > 0 || applyFilterContent.length > 0)
				  {
					if(applyFilterLang.length > 0)
					{
						for(var i = 0; i < alacartePacksArrayAll.length; i++)
						{
							if(alacartePacksArrayAll[i].LANGUAGE_NAME != null && alacartePacksArrayAll[i].LANGUAGE_NAME != "null" && alacartePacksArrayAll[i].LANGUAGE_NAME != undefined && alacartePacksArrayAll[i].LANGUAGE_NAME != "undefined")
							{
								var splitStringLang = alacartePacksArrayAll[i].LANGUAGE_NAME.split(',');
								for (var j = 0; j < splitStringLang.length; j++)
								{
									for(var k=0;k<applyFilterLang.length;k++)
									{
										if (splitStringLang[j] == applyFilterLang[k])
										{
											alacartePacksArrayLang.push(alacartePacksArrayAll[i]);
											k=applyFilterLang.length;
											j=splitStringLang.length;							
										}
									}		
								}
							}
						}	
					}
					else
					{
						alacartePacksArrayLang = alacartePacksArrayAll;
					}
					
					if(applyFilterGenre.length > 0)
					{
						for(var i = 0; i < alacartePacksArrayLang.length; i++)
						{
							if(alacartePacksArrayLang[i].GENRE_NAME != null && alacartePacksArrayLang[i].GENRE_NAME != "null" && alacartePacksArrayLang[i].GENRE_NAME != undefined && alacartePacksArrayLang[i].GENRE_NAME != "undefined")		
							{
	
								//	var splitStringLang = alacartePacksArrayAll[i].LANGUAGE_NAME.split(',');
									var splitStringGenre = alacartePacksArrayLang[i].GENRE_NAME.split(',');
								//	var splitStringContent = alacartePacksArrayAll[i].BOXTYPE.split(',');
									for (var j = 0; j < splitStringGenre.length; j++)
									{
									 for(var k=0;k<applyFilterGenre.length;k++)
									 {
										if (splitStringGenre[j] == applyFilterGenre[k])
											{
												alacartePacksArrayGenre.push(alacartePacksArrayLang[i]);
												k=applyFilterGenre.length;
												j=splitStringGenre.length;
												
											}
									 }		
									}
							}
						}
					}
					else
					{
						alacartePacksArrayGenre= alacartePacksArrayLang;
					}

					if(applyFilterContent.length > 0)
					{
						for(var i = 0; i < alacartePacksArrayGenre.length; i++)
						{
							if(alacartePacksArrayGenre[i].BOXTYPE != null && alacartePacksArrayGenre[i].BOXTYPE != "null" && alacartePacksArrayGenre[i].BOXTYPE != undefined && alacartePacksArrayGenre[i].BOXTYPE != "undefined")
							{
								var splitStringContent = alacartePacksArrayGenre[i].BOXTYPE.split(',');
								for (var j = 0; j < splitStringContent.length; j++)
								{
									for(var k=0;k<applyFilterContent.length;k++)
									{
										if (splitStringContent[j].indexOf(applyFilterContent[k])  !== -1)
										{
											alacartePacksArrayContent.push(alacartePacksArrayGenre[i]);
											k=applyFilterContent.length;
											j=splitStringContent.length;
										}
									}	
								}
							}
						}
					}
					else
					{
						alacartePacksArrayContent= alacartePacksArrayGenre;
					}
					
					
					alacartePacksArray=JSON.parse(JSON.stringify(alacartePacksArrayContent));
					alacartePacksArrayContent.length=0;
					alacartePacksArrayLang.length=0;
					alacartePacksArrayGenre.length=0;
					}
				  else
				  {
					alacartePacksArray = alacartePacksArrayAll;
				  }
												   
				  console.log(alacartePacksArray);	

				

			if(alacartePacksArray.length >= 1)
			{
				$('#alacartePacks_etsk').show();
				$('#alacartePacks_etsk #ulAddOnPacks_trai').show();
				$("#TSAccSetUpPackSel_PackDetail_Alacarte_etsk_UOM").show();
				alacartePacksDiv= $('#AlacarteDropdwnDiv_etsk');
				var priceObject={};
				
			   var tempFilter=$('<div id="dynamichecklistalacarteFilter">');
	   
			   /**Filter option code start by Suresh */
			   var uomFilterData=["All","Monthly","Quarterly","Semi-Annual","Annual","Bi-Annual"];
			   if(window.matchMedia("(max-width: 767px)").matches)
				{
					   var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetAlaCarte" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend><div class="container margLeftAdj"><div class="row">';
					   for ( var uomFilterLoop = 0; uomFilterLoop < 2; uomFilterLoop++) {
						   filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterAlaCarte" id="checkbox-AlaCarte-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-AlaCarte-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					   }
					   filterFormation=filterFormation+'</div><div class="row">';
					   for ( var uomFilterLoop = 2; uomFilterLoop < 4; uomFilterLoop++) {
						   filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterAlaCarte" id="checkbox-AlaCarte-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-AlaCarte-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					   }
					   filterFormation=filterFormation+'</div><div class="row">';
					   for ( var uomFilterLoop = 4; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
						   filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterAlaCarte" id="checkbox-AlaCarte-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-AlaCarte-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
					   }	
					   filterFormation=filterFormation+'</div></div></fieldset></form>';
				}
				else
				{
					var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetAlaCarte" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend>';
					  for ( var uomFilterLoop = 0; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
						   filterFormation+='<input type="radio" name="radio-choice-uomFilterAlaCarte" id="checkbox-AlaCarte-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-AlaCarte-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label>';
					   }
					   filterFormation=filterFormation+'</fieldset></form>';
				}
			   
						   //	var filterFormation = 
				tempFilter.append(filterFormation);


				// alacartePacksDiv.append(tempFilter);
				/**Code Ends */   
				$("#TSAccSetUpPackSel_PackDetail_Alacarte_etsk_UOM").empty();
				$("#TSAccSetUpPackSel_PackDetail_Alacarte_etsk_UOM").append(tempFilter).trigger("create");	
				$('#checkbox-AlaCarte-All').prop('checked',true).checkboxradio("refresh");
				var temp=$('<ul data-role="listview"  id="dynamichecklistalacarte" data-filter="true" background:"blue" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
					
			   for(var i = 0; i < alacartePacksArray.length; i++)
				{
					
					priceObject.siebelName=alacartePacksArray[i].SIEBELNAME;
					priceObject.price=alacartePacksArray[i].PRICE;
					packPriceArray.push(priceObject);	
					priceObject={};
					var checkBoxId = alacartePacksArray[i].SIEBELNAME.replace(/ /g, "msales");
				
					temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ alacartePacksArray[i].PRICE+
							'" name="'
							+ alacartePacksArray[i].SIEBELNAME
							+" - Rs. "
							+alacartePacksArray[i].PRICE
							+ '" data-theme="c" id="Alacartepacks-'+checkBoxId+'" title="'
							+ (alacartePacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="Alacartepacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+alacartePacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+alacartePacksArray[i].PRICE
							+ (alacartePacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
				}
				
				alacartePacksDiv.append(temp);
				
				 $('#AlacarteDropdwnDiv_etsk').trigger('create');
			}		 
			else{
				$('#AlacarteDropdwnDiv_etsk').empty();
				showAlert("alert", Messages.noPackForFilterETSK);
			}   
					  for(var i = 0; i < alacartePacksSelectedDetails.length; i++)
					  {
					   
					  
						  var id = alacartePacksSelectedDetails[i].replace(/ /g, "msales");
						  
					 
						 $("#Alacartepacks-"+id).prop("checked", true).checkboxradio('refresh');
						  
						  
					  }

					  //code here


				 };

				 accountSetupEtskFunc.prototype.getAlacartePacksFailure =  function(res){	
					  
					  showAlert("error", res.errorMessage);
				  };
				 
			
					 /*Code change start by Suresh starts */
			$(document).on('change', 'input:radio[name=radio-choice-uomFilterAlaCarte]',function() {
				/*if (this.value == 'allot') {
					alert("Allot");
				 }
					else if (this.value == 'transfer') {
						alert("Transfer");
					}*/
				
			//	alert("radio btn Value" + this.value);
				var priceObject={};
				checkPackFlag = false;
				
			//	filterAppendFunc()
			temp=$('<ul data-role="listview"  id="dynamichecklistalacarte" background:"blue" data-filter="true" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
			if(this.value == "All")
			{
				for(var i = 0; i < alacartePacksArray.length; i++)
				  {
					// console.log(alacartePacksArray[i].SIEBELNAME);
					priceObject.siebelName=alacartePacksArray[i].SIEBELNAME;
					  priceObject.price=alacartePacksArray[i].PRICE;
					  packPriceArray.push(priceObject);
					  
					  priceObject={};
					  
					  var checkBoxId = alacartePacksArray[i].SIEBELNAME.replace(/ /g, "msales");
					 
					  temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ alacartePacksArray[i].PRICE+
							'" name="'
							+ alacartePacksArray[i].SIEBELNAME
							+" - Rs. "
							+alacartePacksArray[i].PRICE
							+ '" data-theme="c" id="Alacartepacks-'+checkBoxId+'" title="'
							+ (alacartePacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="Alacartepacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+alacartePacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+alacartePacksArray[i].PRICE
							+ (alacartePacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
							   
					 checkPackFlag=true;
				}	
			}
			else
			{
				for(var i = 0; i < alacartePacksArray.length; i++)
				  {
					if(alacartePacksArray[i].DURATION == this.value)
				   { 
					 // console.log(alacartePacksArray[i].SIEBELNAME);
					 priceObject.siebelName=alacartePacksArray[i].SIEBELNAME;
					  priceObject.price=alacartePacksArray[i].PRICE;
					  packPriceArray.push(priceObject);
					  
					  priceObject={};
					  
					  var checkBoxId = alacartePacksArray[i].SIEBELNAME.replace(/ /g, "msales");
					 
					  temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ alacartePacksArray[i].PRICE+
							'" name="'
							+ alacartePacksArray[i].SIEBELNAME
							+" - Rs. "
							+alacartePacksArray[i].PRICE
							+ '" data-theme="c" id="Alacartepacks-'+checkBoxId+'" title="'
							+ (alacartePacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="Alacartepacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+alacartePacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+alacartePacksArray[i].PRICE
							+ (alacartePacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
							   
					 checkPackFlag=true;
				   }
				}
			}  
			if(!checkPackFlag)
			{
				//	$("#dynamichecklistalacarte").remove();
					$('#AlacarteDropdwnDiv_etsk').empty();
					showAlert("alert", Messages.noPackForFilterETSK);
			}
			else{
				//	$("#dynamichecklistalacarte").remove();
					$('#AlacarteDropdwnDiv_etsk').empty();
					$('#AlacarteDropdwnDiv_etsk').append(temp);
					$('#AlacarteDropdwnDiv_etsk').trigger('create');
			}


			});
			/*Binge plus  payable cr starts*/

			$(document).on('change', 'input:radio[name=radio-choice-uomFilterBingeplus]',function() {
				/*if (this.value == 'allot') {
					alert("Allot");
				 }
					else if (this.value == 'transfer') {
						alert("Transfer");
					}*/
				
			//	alert("radio btn Value" + this.value);
				var priceObject={};
				checkPackFlag = false;
				
			//	filterAppendFunc()
			temp=$('<ul data-role="listview"  id="dynamichecklistBingeplus" background:"blue" data-filter="true" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
			if(this.value == "All")
			{
				for(var i = 0; i < BingeplusPacksArray.length; i++)
				  {
					// console.log(alacartePacksArray[i].SIEBELNAME);
					priceObject.siebelName=BingeplusPacksArray[i].SIEBELNAME;
					  priceObject.price=BingeplusPacksArray[i].PRICE;
					  packPriceArray.push(priceObject);
					  
					  priceObject={};
					  
					  var checkBoxId = BingeplusPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
					 
					  temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ BingeplusPacksArray[i].PRICE+
							'" name="'
							+ BingeplusPacksArray[i].SIEBELNAME
							+" - Rs. "
							+BingeplusPacksArray[i].PRICE
							+ '" data-theme="c" id="Bingepluspacks-'+checkBoxId+'" title="'
							+ (BingeplusPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="Bingepluspacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+BingeplusPacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+BingeplusPacksArray[i].PRICE
							+ (BingeplusPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
							   
					 checkPackFlag=true;
				}	
			}
			else
			{
				for(var i = 0; i < BingeplusPacksArray.length; i++)
				  {
					if(BingeplusPacksArray[i].DURATION == this.value)
				   { 
					 // console.log(alacartePacksArray[i].SIEBELNAME);
					 priceObject.siebelName=BingeplusPacksArray[i].SIEBELNAME;
					  priceObject.price=BingeplusPacksArray[i].PRICE;
					  packPriceArray.push(priceObject);
					  
					  priceObject={};
					  
					  var checkBoxId = BingeplusPacksArray[i].SIEBELNAME.replace(/ /g, "msales");
					 
					  temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ BingeplusPacksArray[i].PRICE+
							'" name="'
							+ BingeplusPacksArray[i].SIEBELNAME
							+" - Rs. "
							+BingeplusPacksArray[i].PRICE
							+ '" data-theme="c" id="Bingepluspacks-'+checkBoxId+'" title="'
							+ (BingeplusPacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
							+'"><label for="Bingepluspacks-'
							+checkBoxId+
							/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
							'" style="color:black;margin-left:10px;">'
							+BingeplusPacksArray[i].FRIENDLYNAME
							+" - Rs. "
							+BingeplusPacksArray[i].PRICE
							+ (BingeplusPacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
							+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
							   
					 checkPackFlag=true;
				   }
				}
			}  
			if(!checkPackFlag)
			{
				//	$("#dynamichecklistalacarte").remove();
					$('#BingeplusDropdwnDiv_etsk').empty();
					showAlert("alert", Messages.noPackForFilterETSK);
			}
			else{
				//	$("#dynamichecklistalacarte").remove();
					$('#BingeplusDropdwnDiv_etsk').empty();
					$('#BingeplusDropdwnDiv_etsk').append(temp);
					$('#BingeplusDropdwnDiv_etsk').trigger('create');
			}


			});
			/*Binge plus  payable cr ends*/

			/**code ends */  
				  $(document).on('change', '#TSAccSetUpPackSel_PackName_Binge_etsk', function(){

					  $("#TSAccSetUpPackSel_Save_etsk").hide();
					  $("#TSAccSetUpPackSel_Save_rental_etsk").show();
						boxx=$("#TSAccSetUpDetails_Box_etsk").val();
				/*		if(boxx!=null || boxx != "Select Box Type")
							{
							boxx;
							}
						else{
							boxx=boxTypeForRepush;
							
						}
				*/
						if(!boxx || boxx=="Select Box Type")
						{
							boxx=boxTypeForRepush;
						}
						bingePackCat=$("#TSAccSetUpPackSel_PackName_Binge_etsk").val();
						//dBingeListsplit=$("#TSAccSetUpPackSel_PackName_Binge_etsk").val();
						
							if(bingePackCat!=""){
						//CR# 29066		
						var parameters = [bingePackCat,boxx,offers_etsk_selected,subscriberID];
						//CR# 29066 end
						
					//	var parameters = [bingePackCat,boxx];	
						accountSetupEtskObj.getBingePacks(configObj.adapter.EAIAdapter, configObj.procedure.dogetBingePacksETSK, parameters);
						}
						else {
							$('#bingePacks_etsk').hide();
						}
				$('#BingeDropdwnDiv_etsk input:checked').each(function() {
							
						
							bingePacksSelectedDetails.push(this.name);
					
						});
						//$("input:checkbox:not(:checked)")
						$('#BingeDropdwnDiv_etsk input:not(:checked)').each(function() {
								
								var index = bingePacksSelectedDetails.indexOf(this.name);    
								if (index !== -1) {
									bingePacksSelectedDetails.splice(index, 1);
								}
								 //alert("unchecked"+JSON.stringify(alacartePacksSelectedDetails));
							});
					});
				
$(document).on('change', '#TSAccSetUpPackSel_PackName_Binge_etsk', function(){

					  $("#TSAccSetUpPackSel_Save_etsk").hide();
					  $("#TSAccSetUpPackSel_Save_rental_etsk").show();
						boxx=$("#TSAccSetUpDetails_Box_etsk").val();
				/*		if(boxx!=null || boxx != "Select Box Type")
							{
							boxx;
							}
						else{
							boxx=boxTypeForRepush;
							
						}
				*/
						if(!boxx || boxx=="Select Box Type")
						{
							boxx=boxTypeForRepush;
						}
						bingePackCat=$("#TSAccSetUpPackSel_PackName_Binge_etsk").val();
						
							if(bingePackCat!=""){
						//CR# 29066		
						var parameters = [bingePackCat,boxx,offers_etsk_selected,subscriberID];
						//CR# 29066 end
						
					//	var parameters = [bingePackCat,boxx];	
						accountSetupEtskObj.getBingePacks(configObj.adapter.EAIAdapter, configObj.procedure.dogetBingePacksETSK, parameters);
						}
						else {
							$('#bingePacks_etsk').hide();
						}
				$('#BingeplusDropdwnDiv_etsk input:checked').each(function() {
							
						
							bingePacksSelectedDetails.push(this.name);
					
						});
						//$("input:checkbox:not(:checked)")
						$('#BingeplusDropdwnDiv_etsk input:not(:checked)').each(function() {
								
								var index = bingePacksSelectedDetails.indexOf(this.name);    
								if (index !== -1) {
									bingePacksSelectedDetails.splice(index, 1);
								}
								 //alert("unchecked"+JSON.stringify(alacartePacksSelectedDetails));
							});
					});
				  
				  accountSetupEtskFunc.prototype.getBingePacks = function(adapterName, procedureName, parameters)
				  {
					  serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.dogetBingePacksetskservice);
				  };
				  
				  accountSetupEtskFunc.prototype.getBingePacksSuccess =  function(res){
					  $("div").scrollTop(1100);
						  $("#BingeDropdwnDiv_etsk").empty();
						  //var bingePacksArray=res.bingePacksDetails;
						  
						  bingePacksArrayAll=res.bingePacksDetails;		
						  bingePacksArray=[];
						  bingePacksArray.length=0;
						  bingePacksArrayLang=[];
						  bingePacksArrayGenre=[];
						  bingePacksArrayContent=[];
						  if(applyFilterLang.length > 0 || applyFilterGenre.length > 0 || applyFilterContent.length > 0)
						  {
							if(applyFilterLang.length > 0)
							{
								for(var i = 0; i < bingePacksArrayAll.length; i++)
								{
									if(bingePacksArrayAll[i].LANGUAGE_NAME != null && bingePacksArrayAll[i].LANGUAGE_NAME != "null" && bingePacksArrayAll[i].LANGUAGE_NAME != undefined && bingePacksArrayAll[i].LANGUAGE_NAME != "undefined")
									{
										var splitStringLang = bingePacksArrayAll[i].LANGUAGE_NAME.split(',');
										for (var j = 0; j < splitStringLang.length; j++)
										{
											for(var k=0;k<applyFilterLang.length;k++)
											{
												if (splitStringLang[j] == applyFilterLang[k])
												{
													bingePacksArrayLang.push(bingePacksArrayAll[i]);
													k=applyFilterLang.length;
													j=splitStringLang.length;							
												}
											}		
										}
									}
								}	
							}
							else
							{
								bingePacksArrayLang = bingePacksArrayAll;
							}
							
							if(applyFilterGenre.length > 0)
							{
								for(var i = 0; i < bingePacksArrayLang.length; i++)
								{
									if(bingePacksArrayLang[i].GENRE_NAME != null && bingePacksArrayLang[i].GENRE_NAME != "null" && bingePacksArrayLang[i].GENRE_NAME != undefined && bingePacksArrayLang[i].GENRE_NAME != "undefined")		
									{
			
										//	var splitStringLang = bingePacksArrayAll[i].LANGUAGE_NAME.split(',');
											var splitStringGenre = bingePacksArrayLang[i].GENRE_NAME.split(',');
										//	var splitStringContent = bingePacksArrayAll[i].BOXTYPE.split(',');
											for (var j = 0; j < splitStringGenre.length; j++)
											{
											 for(var k=0;k<applyFilterGenre.length;k++)
											 {
												if (splitStringGenre[j] == applyFilterGenre[k])
													{
														bingePacksArrayGenre.push(bingePacksArrayLang[i]);
														k=applyFilterGenre.length;
														j=splitStringGenre.length;
														
													}
											 }		
											}
									}
								}
							}
							else
							{
								bingePacksArrayGenre= bingePacksArrayLang;
							}

							if(applyFilterContent.length > 0)
							{
								for(var i = 0; i < bingePacksArrayGenre.length; i++)
								{
									if(bingePacksArrayGenre[i].BOXTYPE != null && bingePacksArrayGenre[i].BOXTYPE != "null" && bingePacksArrayGenre[i].BOXTYPE != undefined && bingePacksArrayGenre[i].BOXTYPE != "undefined")
									{
										var splitStringContent = bingePacksArrayGenre[i].BOXTYPE.split(',');
										for (var j = 0; j < splitStringContent.length; j++)
										{
											for(var k=0;k<applyFilterContent.length;k++)
											{
												if (splitStringContent[j].indexOf(applyFilterContent[k])  !== -1)
												{
													bingePacksArrayContent.push(bingePacksArrayGenre[i]);
													k=applyFilterContent.length;
													j=splitStringContent.length;
												}
											}	
										}
									}
								}
							}
							else
							{
								bingePacksArrayContent= bingePacksArrayGenre;
							}
							
							
							bingePacksArray=JSON.parse(JSON.stringify(bingePacksArrayContent));
							bingePacksArrayContent.length=0;
							bingePacksArrayLang.length=0;
							bingePacksArrayGenre.length=0;
							}
						  else
						  {
							bingePacksArray = bingePacksArrayAll;
						  }  
					if(bingePacksArray.length >= 1){

						$('#bingePacks_etsk').show();
						$('#bingePacks_etsk #ulAddOnPacks_trai').show();
						$("#TSAccSetUpPackSel_PackDetail_Binge_etsk_UOM").show();
						
						  bingePacksDiv= $('#BingeDropdwnDiv_etsk');
						var priceObject={};
						  
						var tempFilter=$('<div  id="dynamichecklistpopularFilter">');
						/**Filter option code start by Suresh */
						var uomFilterData=["All","Monthly","Quarterly","Semi-Annual","Annual","Bi-Annual"];
						if(window.matchMedia("(max-width: 767px)").matches)
						{
							var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetBingeEtsk" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend><div class="container margLeftAdj"><div class="row">';
							for ( var uomFilterLoop = 0; uomFilterLoop < 2; uomFilterLoop++) {
								filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterBingeEtsk" id="checkbox-BingeEtsk-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-BingeEtsk-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
							}
							filterFormation=filterFormation+'</div><div class="row">';
							for ( var uomFilterLoop = 2; uomFilterLoop < 4; uomFilterLoop++) {
								filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterBingeEtsk" id="checkbox-BingeEtsk-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-BingeEtsk-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
							}
							filterFormation=filterFormation+'</div><div class="row">';
							for ( var uomFilterLoop = 4; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
								filterFormation+='<div class="col-6 col-md-6 col-sm-6 col-xs-6"><input type="radio" name="radio-choice-uomFilterBingeEtsk" id="checkbox-BingeEtsk-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-BingeEtsk-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label></div>';
							}	
							filterFormation=filterFormation+'</div></div></fieldset></form>';
						}
						else
						{
							var filterFormation='<form><fieldset class="FilterPopUpHeadRadioBtn" id="uomFilterFieldSetBingeEtsk" data-role="controlgroup" data-type="horizontal"><legend><h1>'+selectedLang['selectPkgDuration']+'</h1></legend>';
							for ( var uomFilterLoop = 0; uomFilterLoop < uomFilterData.length; uomFilterLoop++) {
								filterFormation+='<input type="radio" name="radio-choice-uomFilterBingeEtsk" id="checkbox-BingeEtsk-'+uomFilterData[uomFilterLoop] + '"'+'value="'+uomFilterData[uomFilterLoop] + '"'+'class="custom" /><label for="checkbox-BingeEtsk-'+uomFilterData[uomFilterLoop]+'">'+uomFilterData[uomFilterLoop]+'</label>';
							}
							filterFormation=filterFormation+'</fieldset></form>';
						}
						
						//	var filterFormation = 
						tempFilter.append(filterFormation);
						$("#TSAccSetUpPackSel_PackDetail_Binge_etsk_UOM").empty();
						$("#TSAccSetUpPackSel_PackDetail_Binge_etsk_UOM").append(tempFilter).trigger("create");
						$('#checkbox-BingeEtsk-All').prop('checked',true).checkboxradio("refresh");	
						/*Code ends*/	
						  var temp=$('<ul data-role="listview"  id="dynamichecklistBingeEtsk" data-filter="true" background:"blue" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
						  for(var i = 0; i < bingePacksArray.length; i++)
						  {
							  
							  priceObject.siebelName=bingePacksArray[i].SIEBELNAME;
							  priceObject.price=bingePacksArray[i].PRICE;
							  packPriceArray.push(priceObject);	
							  priceObject={};
							  var checkBoxId = bingePacksArray[i].SIEBELNAME.replace(/ /g, "msales");
						  
								temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
									+ bingePacksArray[i].PRICE+
									'" name="'
									+ bingePacksArray[i].SIEBELNAME
									+" - Rs. "
									+bingePacksArray[i].PRICE
									+ '" data-theme="c" id="Bingepacks-'+checkBoxId+'" title="'
									+ (bingePacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
									+'"><label for="Bingepacks-'
									+checkBoxId+
									/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
									'" style="color:black;margin-left:10px;">'
									+bingePacksArray[i].FRIENDLYNAME
									+" - Rs. "
									+bingePacksArray[i].PRICE
									+ (bingePacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
									+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
						  }
						  
						  bingePacksDiv.append(temp);
						$('#BingeDropdwnDiv_etsk').trigger('create');
					}
					else{
						$('#BingeDropdwnDiv_etsk').empty();
						showAlert("alert", Messages.noPackForFilterETSK);
					}
						  
						  
					   
						   for(var i = 0; i < bingePacksSelectedDetails.length; i++)
						   {
							
						   
							   var id = bingePacksSelectedDetails[i].replace(/ /g, "msales");
							   
						  
							  $("#Bingepacks-"+id).prop("checked", true).checkboxradio('refresh');
							   
							   
						   }
				  };
				  
				  accountSetupEtskFunc.prototype.getBingePacksFailure =  function(res){	
						   
						   showAlert("error", res.errorMessage);
					   };
						  
				/*Code change start by Suresh starts */
			$(document).on('change', 'input:radio[name=radio-choice-uomFilterBingeEtsk]',function() {
				
				var priceObject={};
				checkPackFlag = false;
				
			//	filterAppendFunc()
			temp=$('<ul data-role="listview"  id="dynamichecklistBingeEtsk" data-filter="true" background:"blue" data-filter-placeholder="'+selectedLang['searchPackage']+'">');
			if(this.value == "All")
			{
					for(var i = 0; i < bingePacksArray.length; i++)
					{
								priceObject.siebelName=bingePacksArray[i].SIEBELNAME;
								  priceObject.price=bingePacksArray[i].PRICE;
								  packPriceArray.push(priceObject);	
								  priceObject={};
								  var checkBoxId = bingePacksArray[i].SIEBELNAME.replace(/ /g, "msales");
						  
								temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
									+ bingePacksArray[i].PRICE+
									'" name="'
									+ bingePacksArray[i].SIEBELNAME
									+" - Rs. "
									+bingePacksArray[i].PRICE
									+ '" data-theme="c" id="Bingepacks-'+checkBoxId+'" title="'
									+ (bingePacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
									+'"><label for="Bingepacks-'
									+checkBoxId+
									/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
									'" style="color:black;margin-left:10px;">'
									+bingePacksArray[i].FRIENDLYNAME
									+" - Rs. "
									+bingePacksArray[i].PRICE
									+ (bingePacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
									+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');

									checkPackFlag=true;
					
					}
			}
			else
			{
				for(var i = 0; i < bingePacksArray.length; i++)
				{
					if(bingePacksArray[i].DURATION == this.value)
					{
								priceObject.siebelName=bingePacksArray[i].SIEBELNAME;
								  priceObject.price=bingePacksArray[i].PRICE;
								  packPriceArray.push(priceObject);	
								  priceObject={};
								  var checkBoxId = bingePacksArray[i].SIEBELNAME.replace(/ /g, "msales");
						  
								temp.append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiPopular" aria-hidden="true" name ="'+checkBoxId+'" value="'+checkBoxId+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
									+ bingePacksArray[i].PRICE+
									'" name="'
									+ bingePacksArray[i].SIEBELNAME
									+" - Rs. "
									+bingePacksArray[i].PRICE
									+ '" data-theme="c" id="Bingepacks-'+checkBoxId+'" title="'
									+ (bingePacksArray[i].FLEXI_PACK=='Y'?'flexi':'regular') 
									+'"><label for="Bingepacks-'
									+checkBoxId+
									/*+ paidRegionalPackageArray[i].SIEBELNAME+*/
									'" style="color:black;margin-left:10px;">'
									+bingePacksArray[i].FRIENDLYNAME
									+" - Rs. "
									+bingePacksArray[i].PRICE
									+ (bingePacksArray[i].FLEXI_PACK=='Y'?'<i type="block" data-other-attr="XX" class="fa fa-plus-circle" style="font-size:24px;padding-left:5px" aria-hidden="true"></i>':'')
									+ '</label><div style="background:#e1e1e1;margin:2% 5%;display:none;"></div></li>');
									

									checkPackFlag=true;
					}
				}
			}
			

			if(!checkPackFlag)
			{
				$("#BingeDropdwnDiv_etsk").empty();
				showAlert("alert", Messages.noPackForFilterETSK);
			}
			else
			{
				$("#BingeDropdwnDiv_etsk").empty();
				$('#BingeDropdwnDiv_etsk').append(temp);
				$('#BingeDropdwnDiv_etsk').trigger('create');
			}		
		});
			   

			/**code ends */  
			
			screenTwo1etsk.prototype.validateFields = function()
			{ 
				
					screenTwoSelf1etsk.fName  = $("#TSAccSetUpDetails_FName_etsk").val();
					screenTwoSelf1etsk.fName=screenTwoSelf1etsk.fName.replace(/^[a-z]/, function(m){ return m.toUpperCase(); });

					screenTwoSelf1etsk.lName = $("#TSAccSetUpDetails_LName_etsk").val();
					screenTwoSelf1etsk.lName=screenTwoSelf1etsk.lName.replace(/^[a-z]/, function(m){ return m.toUpperCase(); }); 

					screenTwoSelf1etsk.addLine1 = $("#TSAccSetUpDetails_Address1_etsk").val();
					screenTwoSelf1etsk.addLine1=screenTwoSelf1etsk.addLine1.replace(/^[a-z]/, function(m){ return m.toUpperCase(); }); 

					screenTwoSelf1etsk.addLine2 = $("#TSAccSetUpDetails_Address2_etsk").val();
					screenTwoSelf1etsk.addLine2=screenTwoSelf1etsk.addLine2.replace(/^[a-z]/, function(m){ return m.toUpperCase(); }); 

					screenTwoSelf1etsk.mobileNo = $("#TSAccSetUpDetails_Mobile_etsk").val();
					
					//added by karthi
					screenTwoSelf1etsk.secondarymobileNo = $("#TSAccSetUpDetails_SecondaryMobile_etsk").val();
					//alert("screenTwoSelf.secondarymobileNo"+screenTwoSelf.secondarymobileNo);
					//alert("screenTwoSelf.secondarymobileNo"+screenTwoSelf.secondarymobileNo);
					//end

					screenTwoSelf1etsk.langType = $("#TSAccSetUpDetails_languageSelect_etsk").val();
					screenTwoSelf1etsk.SecondlangType = $("#TSAccSetUpDetails_SecondlanguageSelect_etsk").val();

					//email
					screenTwoSelf1etsk.emailAddress = $("#TSAccSetUpDetails_emailId_etsk").val();
					//end

					screenTwoSelf1etsk.town = $("#TSAccSetUpDetails_Town_etsk").val();
					//CR# 29066
					screenTwoSelf1etsk.etskSelectedOfferValue = $("#TSAccSetUpDetails_offers_etsk").val();
					//CR# 29066 end
					screenTwoSelf1etsk.boxType = $("#TSAccSetUpDetails_Box_etsk").val();

					/*etsk multi tv CR starts*/
					screenTwoSelf1etsk.boxTypeSec1=$("#TSAccSetUpDetails_Box2_etsk").val();
					screenTwoSelf1etsk.boxTypeSec2=$("#TSAccSetUpDetails_Box3_etsk").val();
					screenTwoSelf1etsk.boxTypeSec3=$("#TSAccSetUpDetails_Box4_etsk").val();
					/*etsk multi tv CR ends*/

					screenTwoSelf1etsk.landmark = $("#TSAccSetUpDetails_Landmark_etsk").val();
					screenTwoSelf1etsk.landmark=screenTwoSelf1etsk.landmark.replace(/^[a-z]/, function(m){ return m.toUpperCase(); }); 

					screenTwoSelf1etsk.bulidingName = $("#TSAccSetUpDetails_Building_etsk").val();
					screenTwoSelf1etsk.bulidingName=screenTwoSelf1etsk.bulidingName.replace(/^[a-z]/, function(m){ return m.toUpperCase(); }); 

					var regexNumber=/^[0-9]*$/;
					var regexSpChar=/^[a-zA-Z.0-9]*$/;
					var regexEmail = /^([a-zA-Z0-9_\.\-])+\@(([a-zA-Z0-9\-])+\.)+([a-zA-Z0-9]{2,4})+$/;
					
					
					
					
					
					
					/*Special Char validation */


					if (regexSpChar.test(screenTwoSelf1etsk.fName)) {
						validNum = true;
					}
					else {
						showAlert("alert", Messages.spCharFnameLname);
						return false;
					}
					if (regexSpChar.test(screenTwoSelf1etsk.lName)) {
						validNum = true;
					}
					else {
						showAlert("alert", Messages.spCharFnameLname);
						return false;
					}


//							ends 

					//added by karthi
					
					if (regexNumber.test(screenTwoSelf1etsk.secondarymobileNo)) {
						validNum = true;
					}else {
						showAlert("alert", Messages.invalidCharacters);
						return false;
					}
					//end
					
					if (regexNumber.test(screenTwoSelf1etsk.mobileNo)) {
						validNum = true;
					}else {
						showAlert("alert", Messages.invalidCharacters);
						return false;
					}
					if(!validationObj.isMandatory(screenTwoSelf1etsk.fName))
					{
						showAlert("alert",Messages.emptyFName);
					//	alert(Messages.emptyFName);
						return false;
					}
					if(screenTwoSelf1etsk.fName==="First Name")
					{
						showAlert("alert",Messages.emptyFName);
						return false;
					}
					if(!validationObj.isMandatory(screenTwoSelf1etsk.lName)){
						showAlert("alert",Messages.emptyLName);
						return false;
					}
					if(screenTwoSelf1etsk.lName==="Last Name")
					{
						showAlert("alert",Messages.emptyLName);
						return false;
					}
					//added by karthi
					/*if(screenTwoSelf.mobileNo.length < 10){
						showAlert("alert",Messages.emptyMobileNumber);
						return false;
					}*/
					
					/*if(!validationObj.isMandatory(screenTwoSelf.secondarymobileNo)){
						showAlert("alert",Messages.emptyMobileNumber);
						return false;
					}*/
					/*else 
					{*/
					//alert("screenTwoSelf.secondarymobileNo="+screenTwoSelf.secondarymobileNo);
					
					if(screenTwoSelf1etsk.secondarymobileNo === "" || screenTwoSelf1etsk.secondarymobileNo === null){
						//do nothing
					}else{
						if(screenTwoSelf1etsk.secondarymobileNo.length != 10){
							showAlert("alert",Messages.secondaryvalidMobile);
							
							return false;
						}
					}
					
						
						
					/*}*/
					//end
					if(!validationObj.isMandatory(screenTwoSelf1etsk.mobileNo)){
						showAlert("alert",Messages.emptyMobileNumber);
						return false;
					}
					else
					{
						if(screenTwoSelf1etsk.mobileNo.length < 10){
							showAlert("alert",Messages.validMobile);
							return false;
						}
					}
					
					
					//mobile no validation --start with 6,7,8,9
					var regexNumber1=/^[6-9]/;
					if(screenTwoSelf1etsk.mobileNo!='')
						{		
							if (regexNumber1.test(screenTwoSelf1etsk.mobileNo)) {
							validNum = true;
							}else {
								showAlert("alert", Messages.mobileNoValidationErrorPrimary);
								return false;
							}
						}
					
					if(screenTwoSelf1etsk.secondarymobileNo!='')
						{		
							if (regexNumber1.test(screenTwoSelf1etsk.secondarymobileNo)) {
								validNum = true;
							}else {
								showAlert("alert", Messages.mobileNoValidationErrorSecondary);
								return false;
							}
						}
					//mobile no validation end
					//email id

					if(screenTwoSelf1etsk.emailAddress!==""){
						if (!regexEmail.test(screenTwoSelf1etsk.emailAddress)) {
							showAlert("alert",Messages.validEmailAddress);
							return false;

						}
					}

					//end

					if(!validationObj.isMandatory(screenTwoSelf1etsk.addLine1)){
						showAlert("alert",Messages.emptyAddLine1);
						return false;
					}
					if(screenTwoSelf1etsk.addLine1==="Address line 1")
					{
						showAlert("alert",Messages.emptyAddLine1);
						return false;
					}
					if(!validationObj.isMandatory(screenTwoSelf1etsk.addLine2)){
						showAlert("alert",Messages.emptyAddLine2);
						return false;
					}
					if(screenTwoSelf1etsk.addLine2==="Address line 2")
					{
						showAlert("alert",Messages.emptyAddLine2);
						return false;
					}
					//added by karthi building
					if(!validationObj.isMandatory(screenTwoSelf1etsk.bulidingName)){
						showAlert("alert",Messages.bulidingName);
						return false;
					}
					if(screenTwoSelf1etsk.bulidingName==="Building")
					{
						showAlert("alert",Messages.bulidingName);
						return false;
					}
					//end
					
					if(!validationObj.isMandatory(screenTwoSelf1etsk.town)){
						showAlert("alert",Messages.emptyTown);
						flag = false;
						return flag;
					}
					if(!validationObj.isMandatory(screenTwoSelf1etsk.langType)){
						showAlert("alert",Messages.emptyLangType);
						return false;
					}
					//CR# 29066
					if(!validationObj.isMandatory(screenTwoSelf1etsk.etskSelectedOfferValue)){
						showAlert("alert",Messages.emptyETSKOfferType);
						return false;
					}
					//CR# 29066 end
					if(!validationObj.isMandatory(screenTwoSelf1etsk.boxType)){
						showAlert("alert",Messages.emptyboxType);
						return false;
					}

					/*etsk multi tv CR starts*/
					
					 if(etskMultiVal=="Y")
					{
						/*
						if(!validationObj.isMandatory(screenTwoSelf1etsk.boxTypeSec1)){
							showAlert("alert",Messages.sec1BoxEnter);
							return false;
						}
						if(!validationObj.isMandatory(screenTwoSelf1etsk.boxTypeSec2)){
							showAlert("alert",Messages.sec2BoxEnter);
							return false;
						}
						if(!validationObj.isMandatory(screenTwoSelf1etsk.boxTypeSec3)){
							showAlert("alert",Messages.sec3BoxEnter);
							return false;
						}
						*/
						if(screenTwoSelf1etsk.boxTypeSec3 !="")
						{
							if(screenTwoSelf1etsk.boxTypeSec1 =="")
							{
								showAlert("alert",Messages.sec1sec2BoxEnter);
								return false;
							}
							if(screenTwoSelf1etsk.boxTypeSec2 =="")
							{
								showAlert("alert",Messages.sec2BoxEnter);
								return false;
							}
						}
						if(screenTwoSelf1etsk.boxTypeSec2 !="")
						{
							if(screenTwoSelf1etsk.boxTypeSec1 =="")
							{
								showAlert("alert",Messages.sec1OnlyBoxEnter);
								return false;
							}
						}
					}
					
					/*etsk multi tv CR ends*/
				
				return true;
			};
			
			
			
			
			
			screenTwo1etsk.prototype.translateScreen = function(response1){
				screenTwoSelf1etsk.name = response1.name;
				screenTwoSelf1etsk.mobileNo = response1.mobile;
				screenTwoSelf1etsk.address = response1.address;
				screenTwoSelf1etsk.landmark = response1.landmark;
				screenTwoSelf1etsk.pin = response1.pincode;
				screenTwoSelf1etsk.boxType = response1.boxType;
				screenTwoSelf1etsk.langType = response1.langType;
				screenTwoSelf1etsk.SecondlangType = response1.SecondlangType;
				screenTwoSelf1etsk.town = response1.town;
				//screenTwoSelf1etsk.saveBTN = response.saveAndNext;
				//screenTwoSelf1etsk.cancelBTN = response.cancel;
				//added for trai
				screenTwoSelf1etsk.saveBTN1 = response1.saveAndNext1;
				screenTwoSelf1etsk.cancelBTN1 = response1.cancel1;
				//end
				//added for trai ocs with primary and secondary
				screenTwoSelf1etsk.registerBTN = response1.register;
				//end
				//email
				screenTwoSelf1etsk.emailAddress = response1.emailAddress;
				screenTwoSelf1etsk.setScreenLabels();
			};

			screenTwo1etsk.prototype.setScreenLabels = function(){
				//demo acc modification Atul
			/*The following code commented by Suresh */
			/*	if (DemoAcc == '1') {
					$('.headerText').text(selectedLang['DemoAccountSetup']);
				}
				else if(pendingReg == '1'){
					$('.headerText').text(selectedLang['repushOrderModuleHeader']);
				}
				else {
					$('.headerText').text(selectedLang['accountSetupTrai']);
				}
			*/	
			/*commenting ends*/
				//demo acc modification Atul end
				$("#TSAccSetUpDetails_Name_etsk").text(screenTwoSelf1etsk.name);
				$("#TSAccSetUpDetails_MobileLabel_etsk").text(screenTwoSelf1etsk.mobileNo );
				$("#TSAccSetUpDetails_Address_etsk").text(screenTwoSelf1etsk.address);
				$("#TSAccSetUpDetails_LandmarkLabel_etsk").text(screenTwoSelf1etsk.landmark);
				$("#TSAccSetUpDetails_PINLabel_etsk").text(screenTwoSelf1etsk.pin);
				$("#TSAccSetUpDetails_TownLabel_etsk").text(screenTwoSelf1etsk.town );
				$("#TSAccSetUpDetails_BoxLabel_etsk").text(screenTwoSelf1etsk.boxType);
				$("#TSAccSetUpDetails_LangLabel_etsk").text(screenTwoSelf1etsk.langType);
				$("#TSAccSetUpDetails_SecondLangLabel_etsk").text(screenTwoSelf1etsk.SecondlangType);
				//$("#TSAccSetUpDetails_Save").val(screenTwoSelf1etsk.saveBTN);
				//$("#TSAccSetUpDetails_Cancel").val(screenTwoSelf1etsk.cancelBTN);
				//added for trai
				$("#TSAccSetUpDetails_Save_etsk").val(screenTwoSelf1etsk.saveBTN1);
				$("#TSAccSetUpDetails_Cancel_etsk").val(screenTwoSelf1etsk.cancelBTN1);
				//end
				/*//added for ocs with primary and secondary
				$("#TSAccSetUpDetails_tskprimaryregisterbutton").val(screenTwoSelf1etsk.registerBTN);
				$("#TSAccSetUpDetails_tsksecondaryregisterbutton1").val(screenTwoSelf1etsk.registerBTN);
				$("#TSAccSetUpDetails_tsksecondaryregisterbutton2").val(screenTwoSelf1etsk.registerBTN);
				$("#TSAccSetUpDetails_tsksecondaryregisterbutton3").val(screenTwoSelf1etsk.registerBTN);*/
				//end
				
				//email
				$("#TSAccSetUpDetails_emailIdLabel_etsk").text(screenTwoSelf1etsk.emailAddress);
				//$("#TSAccSetUpDetails_LangLabel").text(screenTwoSelf.langType);
			};
			
			
			
			
			$("#selctedPacksDisplayPrimaryAndRepush_etsk").on("click",function(e){
				   dropClick=true;

			   });

			   $('#selctedPacksDisplayPrimaryAndRepush_etsk').on('change', '[type=checkbox]', function() {
			
				   $("div").scrollTop(1100);
				 
				   $("#TSAccSetUpPackSel_Save_etsk").hide();
				   $("#TSAccSetUpPackSel_Save_rental_etsk").show();
				   
					$('#TSDemoAccSetUpPackSel_etsk').hide();
					$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
					$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
					
				
					
				   var basepackSeelctedtoDrop=false;
				   var droppinPackPrice="";
				   

				   $('#selctedPacksDisplayPrimaryAndRepush_etsk input:checked').each(function() {
					 
					 if(dropClick==false){
						 dropPackName= this.name;
					   }else if(dropClick==true){
						   notDropPackName=this.name;
						   dropClick=false;
					   }
			
						
					});
				   if (((userOS=="iOS")||(userOS=="Android"))&&(typeof(cordova) == 'object')){
				
				   if(dropClick==false){
					   var x=dropPackName.split("-");
					   droppinPackPrice=x[x.length-1].substring(4, x[x.length-1].length);
					   //ETSK reg under partnerQuote start
					   if(quotationModPincode_etsk && glbChkForAddPriceVar_etsk)
					   {
						globalAddPrice_PQ_etsk=parseFloat(globalAddPrice_PQ_etsk)-parseFloat(droppinPackPrice);
						quotationModPincode_etsk=false;
						glbChkForAddPriceVar_etsk=false;
					   }
					   //ETSK reg under partnerQuote ends
					   var index = selectedAllPacks.indexOf(dropPackName); 
					   if (index !== -1) {	
						
							   selectedAllPacks.splice(index, 1);
							   /*bingeplus change starts suresh*/
							   selectedAllPacksCategoryETSK.splice(index, 1);
							   /*bingeplus change ends suresh*/
							   /* Binge plus payable code starts*/
							   for(i=0;i<selectedAllPacks.length;i++){
								if(i == 0){
									bingeplusselectedpacks=[];
									continue;
									
								}
								else{
									bingeplusselectedpacks.push(selectedAllPacks[i]);
								}
							}
							/* Binge plus payable code ends*/
							   
						   }
				   }
				 
				   }
				   else{
					   if(dropClick==false){
						   var x=(this.name).split("-");
						   droppinPackPrice=x[x.length-1].substring(4, x[x.length-1].length);
						   //ETSK reg under partnerQuote starts
						   if(quotationModPincode_etsk && glbChkForAddPriceVar_etsk)
						   {
							globalAddPrice_PQ_etsk=parseFloat(globalAddPrice_PQ_etsk)-parseFloat(droppinPackPrice);
							quotationModPincode_etsk=false;
							glbChkForAddPriceVar_etsk=false;
						   }
						   //ETSK reg under partnerQuote ends
						  
					  /*secondarybasePackAmountTrai1=0;
					   secondarybasePackAmountTrai2=0;
					   secondarybasePackAmountTrai3=0;*/
					  
						   var index = selectedAllPacks.indexOf(this.name); 
						   if (index !== -1) {	
							
								   selectedAllPacks.splice(index, 1);
								   /*bingeplus change starts suresh*/
									selectedAllPacksCategoryETSK.splice(index, 1);
									/*bingeplus change ends suresh*/
								   for(i=0;i<selectedAllPacks.length;i++){
									if(i==0){
										bingeplusselectedpacks=[];
										continue;
									}
									else{
										bingeplusselectedpacks.push(selectedAllPacks[i]);
									}
								}
								/* Binge plus payable code ends*/
								 
							   }
					   }
				   }
					
				  
				
					   $('#selctedPacksDisplayPrimaryAndRepush_etsk').empty();
						  var temp="";
							 temp=$('<ul data-role="listview"  >');
							  //var temp="";
							  var AddPrice=0;
							  for(var i = 0; i <selectedAllPacks.length; i++)
							  {
								  

								  if(i==0){
									  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
									  
								  }else{
									  
							  
								  var x=selectedAllPacks[i].split("-");
								  //alert("x"+JSON.stringify(x));

								  /* CR-54377 bingeplus code starts */
									pricCalcFoundbingeplusPric = false;
						
									for(var bplusselectindex=0;bplusselectindex<fBingeListsplit.length;bplusselectindex++){
										if(fBingeListsplit[bplusselectindex]==selectedAllPacksCategoryETSK[i].split('~')[1]) {
											pricCalcFoundbingeplusPric = true;
										}
									}
									
									if(boxx == bingeplus_box || boxTypeForRepush == bingeplus_box)
									{
										pricCalcFoundbingeplusPric = false;
									}
									if(!(pricCalcFoundbingeplusPric))
									{
										AddPrice=parseFloat(AddPrice)+parseFloat(x[x.length-1].substring(4, x[x.length-1].length));
									}
									toViewPrimPackPriceGlb=AddPrice;
								/* CR-54377 bingeplus code ends */
									   
									   
									   var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
									   if(subPackStore[selectedAllPacks[i]]) {
										   for(var subPack in subPackStore[selectedAllPacks[i]]) {
											   subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
										   }
									   }
									   subPackVar += '</div>';
					   
									   var temp2 = $('<li class="item SelectedPacksPopular">');
					   
										 temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
												 + selectedAllPacks[i]+
												   '" name="'
												   + selectedAllPacks[i]
												   + '" data-theme="c" id="Drop-ID-'+selectedAllPacks[i]+'"><label for="Drop-ID-'+selectedAllPacks[i]+'" style="color:black;">'
											 +selectedAllPacks[i]
												 /*+" - Rs. "
												   +selectedAllPacks[i].pricePt*/
											 + '</label>');// + subPackVar + '</li>');
									   
									   temp2.append(subPackVar);
									   temp.append(temp2);
								  }
							  }
							  
						  
				
				/*  	secondarybasePackAmountTrai1=0;
					   secondarybasePackAmountTrai2=0;
					   secondarybasePackAmountTrai3=0;*/
							  //old
					  //finalAmountTrai=basePackAmountTrai+AddPrice+secondarybasePackAmountTrai1+secondarybasePackAmountTrai2+secondarybasePackAmountTrai3;
					  
							  finalAmountTrai=basePackAmountTrai+AddPrice;					  
							  $('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
							  
							   $('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');
							  
							 var infoFinalDropcheckingDetails=this.name;

							 var test=infoFinalDropcheckingDetails.replace(/(.*?) Rs.*/i, "$1");
							
							 var sendDetails=test.substring(0, test.length-2);

						   var uncheckIDPopular="Popularpacks-"+(sendDetails.replace(/ /g, "msales"));
							  var uncheckIDAlacarte="Alacartepacks-"+(sendDetails.replace(/ /g, "msales"));
							  var uncheckIDBroadcast="BroadcastPacks-"+(sendDetails.replace(/ /g, "msales"));
							  var uncheckIDTatasky="Tataskypacks-"+(sendDetails.replace(/ /g, "msales"));
							  //for binge
							  var uncheckIDBinge="Bingepacks-"+(sendDetails.replace(/ /g, "msales"));
							    /*Bing plus payable code starts */
							var uncheckIDBingeplus="Bingepluspacks-"+(sendDetails.replace(/ /g, "msales"));
								/*Bing plus payable code ends */
							 
							 
							 
						
							 $("#"+uncheckIDPopular).prop("checked",false);
							  $("#"+uncheckIDAlacarte).prop("checked",false);
							  $("#"+uncheckIDBroadcast).prop("checked",false);
							  $("#"+uncheckIDTatasky).prop("checked",false);
							  //binge

							  
							  $("#"+uncheckIDBinge).prop("checked",false);
							     /*Bing plus payable code starts */
				$("#"+uncheckIDBingeplus).prop("checked",false);
				/*Bing plus payable code starts */

							  $($("#"+uncheckIDPopular).parent().parent().find('div')[1]).hide();
							  
							  valueRechargePopulate=parseFloat(valueRechargePopulate)-parseFloat(droppinPackPrice);
							  
						 
								if(valueRechargePopulate<=0)
								{
									valueRechargePopulate=0;
								}
							
								
								$("#TSAccSetUpPackSel_RechargeAmount_etsk").val((finalAmountTrai)+"");
								
							
								$(".ui-li-count").css("display","none");
								
								
				
			   });
			
		
		
			   $('#PopularDropdwnDiv_etsk').on('change', '[type=checkbox]', function() {
				 
				   $("#TSAccSetUpPackSel_Save_etsk").hide();
				   $("#TSAccSetUpPackSel_Save_rental_etsk").show();
					//addOnPackageSiebelName="";

					$('#PopularDropdwnDiv_etsk input:checked').each(function() {
						
						if(this.title == 'flexi') {
							var subPackDiv = $(this).parent().parent().find('div')[1];
							$(subPackDiv).show();
							
							if(subPackStore[this.name]) {
								$(subPackDiv).empty();
								for(var subPack in subPackStore[this.name]) {
									$(subPackDiv).append('<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[this.name][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[this.name][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[this.name][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>');
								}
							} else {
								$(subPackDiv).addClass(this.name.split(' -')[0].replaceAll(' ','-'));
								serviceObj.callAdapter(configObj.adapter.SqlODSRechargeReversal, configObj.procedure.retrieveSubPacks, [this.name], configObj.modules.retrieveSubPacks);
							}
						}
			
						selectedAllPacks.push(this.name);
						/*bingeplus change starts suresh*/
						selectedAllPacksCategoryETSK.push(this.name + "~"+$("#TSAccSetUpPackSel_PackName_Popular_etsk").val());
						/*bingeplus change ends suresh*/
						
						
					});
					
					$('#PopularDropdwnDiv_etsk input:not(:checked)').each(function() {
						
						if(this.title == 'flexi') {
							var subPackDiv = $(this).parent().parent().find('div')[1];
							$(subPackDiv).hide();
						}
						
						var index = selectedAllPacks.indexOf(this.name);
						if (index !== -1) {
							selectedAllPacks.splice(index, 1);
							/*bingeplus change starts suressh*/
							selectedAllPacksCategoryETSK.splice(index, 1);
							/*bingeplus change ends  suresh*/
						}
						
					});
					
					var selectedAllUniquePacks = [];
				
					$.each(selectedAllPacks, function(i, el){
						
						if($.inArray(el, selectedAllUniquePacks) === -1) selectedAllUniquePacks.push(el);
					});
					

					/*bingeplus change starts suresh*/
					var selectedAllPacksCategoryUniquePacksETSK = [];
					$.each(selectedAllPacksCategoryETSK, function(i, elCt){
						if($.inArray(elCt, selectedAllPacksCategoryUniquePacksETSK) === -1) selectedAllPacksCategoryUniquePacksETSK.push(elCt);
					});
					
					selectedAllPacksCategoryETSK=[];
					for(var k=0;k<selectedAllPacksCategoryUniquePacksETSK.length;k++){
						selectedAllPacksCategoryETSK.push(selectedAllPacksCategoryUniquePacksETSK[k]);
					}
					/*bingeplus change ends suresh*/
			
					selectedAllPacks=[];
					
					for(var k=0;k<selectedAllUniquePacks.length;k++){
						selectedAllPacks.push(selectedAllUniquePacks[k]);
					}
					
					

					$('#selctedPacksDisplayPrimaryAndRepush_etsk').empty();
					var temp=$('<ul data-role="listview"  >');
					  //var temp="";
					 var AddPrice=0;
					  for(var i = 0; i < selectedAllPacks.length; i++)
					  {

						  
						  if(i==0){
							  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
							  
						  }else{
							  //alert("selectedAllPacks"+JSON.stringify(selectedAllPacks));
							  
							  var x=selectedAllPacks[i].split("-");
							  //alert("x"+JSON.stringify(x));
							  /* CR-54377 bingeplus code starts */
							  pricCalcFoundbingeplusPric = false;
				
								for(var bplusselectindex=0;bplusselectindex<fBingeListsplit.length;bplusselectindex++){
									if(fBingeListsplit[bplusselectindex]==selectedAllPacksCategoryETSK[i].split('~')[1]) {
										pricCalcFoundbingeplusPric = true;
									}
								}
								
								if(boxx == bingeplus_box || boxTypeForRepush == bingeplus_box)
								{
									pricCalcFoundbingeplusPric = false;
								}
								if(!(pricCalcFoundbingeplusPric))
								{
									AddPrice=parseFloat(AddPrice)+parseFloat(x[x.length-1].substring(4, x[x.length-1].length));
								}
								toViewPrimPackPriceGlb=AddPrice;
							 /* CR-54377 bingeplus code ends */
							   
							   
							   //alert("AddPrice"+AddPrice);
							   var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
							   if(subPackStore[selectedAllPacks[i]]) {
								   for(var subPack in subPackStore[selectedAllPacks[i]]) {
									   subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
								   }
							   }
							   subPackVar += '</div>';
			   
							   var temp2 = $('<li class="item SelectedPacksPopular">');
			   
								 temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
										 + selectedAllPacks[i]+
										   '" name="'
										   + selectedAllPacks[i]
										   + '" data-theme="c" id="Popular-ID-'+selectedAllPacks[i]+'"><label for="Popular-ID-'+selectedAllPacks[i]+'" style="color:black;">'
									 +selectedAllPacks[i]
										 /*+" - Rs. "
										   +selectedAllPacks[i].pricePt*/
									 + '</label>');// + subPackVar + '</li>');
							   
							   temp2.append(subPackVar);
							   temp.append(temp2);
						  }
				  
							  
					  }
					  
				

					  /*secondarybasePackAmountTrai1=0;
					   secondarybasePackAmountTrai2=0;
					   secondarybasePackAmountTrai3=0;*/
					  //old
					  //finalAmountTrai=basePackAmountTrai+AddPrice+secondarybasePackAmountTrai1+secondarybasePackAmountTrai2+secondarybasePackAmountTrai3;
				  
					  finalAmountTrai=basePackAmountTrai+AddPrice;
				   
					  $('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
					  
					   $('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');
					  
					 sumAddOn_popular=0;
					var pricePointPopularPackage=[];
					$('#PopularDropdwnDiv_etsk input:checked').each(function() {
						pricePointPopularPackage.push(this.value);   	
					});
					for (var i=0;i<pricePointPopularPackage.length;i++)
					{
						if(pricePointPopularPackage[i]=="")
						{
							pricePointPopularPackage[i]=0;
						}
						sumAddOn_popular += parseFloat(pricePointPopularPackage[i]);
						
					}
					
					
					valueRechargePopulate=parseFloat(valueRechargePopulate)+parseFloat(sumAddOn_popular);
					
					if(valueRechargePopulate<=0)
					{
						valueRechargePopulate=0;
					}	
					
					$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(finalAmountTrai);
					$(".ui-li-count").css("display","none");
					
					
				});
			   
	
			   
			   
			   
			   
			   $('#TataskyDropdwnDiv_etsk').on('change', '[type=checkbox]', function() {
				  
				   $("#TSAccSetUpPackSel_Save_etsk").hide();
				   $("#TSAccSetUpPackSel_Save_rental_etsk").show();
				
					$('#TataskyDropdwnDiv_etsk input:checked').each(function() {
						
						selectedAllPacks.push(this.name);
						/*bingeplus change starts suresh*/
						selectedAllPacksCategoryETSK.push(this.name + "~"+$("#TSAccSetUpPackSel_PackName_Tatasky_etsk").val());
						/*bingeplus change ends suresh*/
						
					});
					
					$('#TataskyDropdwnDiv_etsk input:not(:checked)').each(function() {
						   
						var index = selectedAllPacks.indexOf(this.name);    
						if (index !== -1) {
							selectedAllPacks.splice(index, 1);
							/*bingeplus change starts suresh*/
							selectedAllPacksCategoryETSK.splice(index, 1);
							/*bingeplus change ends suresh*/
						}
						
					});
					
					var selectedAllUniquePacks = [];
					$.each(selectedAllPacks, function(i, el){
						if($.inArray(el, selectedAllUniquePacks) === -1) selectedAllUniquePacks.push(el);
					});

					/*bingeplus change starts suresh*/
					var selectedAllPacksCategoryUniquePacksETSK = [];
					$.each(selectedAllPacksCategoryETSK, function(i, elCt){
						if($.inArray(elCt, selectedAllPacksCategoryUniquePacksETSK) === -1) selectedAllPacksCategoryUniquePacksETSK.push(elCt);
					});
					
					selectedAllPacksCategoryETSK=[];
					for(var k=0;k<selectedAllPacksCategoryUniquePacksETSK.length;k++){
						selectedAllPacksCategoryETSK.push(selectedAllPacksCategoryUniquePacksETSK[k]);
					}
					/*bingeplus change ends suresh*/
					
					
					selectedAllPacks=[];
					
					for(var k=0;k<selectedAllUniquePacks.length;k++){
						selectedAllPacks.push(selectedAllUniquePacks[k]);
					}
					
				
					
					
					$('#selctedPacksDisplayPrimaryAndRepush_etsk').empty();
					var temp=$('<ul data-role="listview"  >');
					  //var temp="";
					var AddPrice=0;
					  for(var i = 0; i < selectedAllPacks.length; i++)
					  {
						  
						  
						  if(i==0){
							  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
							  
						  }else{
						  //add here
							  var x=selectedAllPacks[i].split("-");
							  
							  /* CR-54377 bingeplus code starts */
							  pricCalcFoundbingeplusPric = false;
				
								for(var bplusselectindex=0;bplusselectindex<fBingeListsplit.length;bplusselectindex++){
									if(fBingeListsplit[bplusselectindex]==selectedAllPacksCategoryETSK[i].split('~')[1]) {
										pricCalcFoundbingeplusPric = true;
									}
								}
							
								if(boxx == bingeplus_box || boxTypeForRepush == bingeplus_box)
								{
									pricCalcFoundbingeplusPric = false;
								}
								if(!(pricCalcFoundbingeplusPric))
								{
									AddPrice=parseFloat(AddPrice)+parseFloat(x[x.length-1].substring(4, x[x.length-1].length));
								}
								toViewPrimPackPriceGlb=AddPrice;
							 /* CR-54377 bingeplus code ends */  
							   
							
							  
							   var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
							   if(subPackStore[selectedAllPacks[i]]) {
								   for(var subPack in subPackStore[selectedAllPacks[i]]) {
									   subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
								   }
							   }
							   subPackVar += '</div>';
			   
							   var temp2 = $('<li class="item SelectedPacksPopular">');
			   
								 temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
										 + selectedAllPacks[i]+
										   '" name="'
										   + selectedAllPacks[i]
										   + '" data-theme="c" id="Tatasky-ID-'+selectedAllPacks[i]+'"><label for="Tatasky-ID-'+selectedAllPacks[i]+'" style="color:black;">'
									 +selectedAllPacks[i]
										 /*+" - Rs. "
										   +selectedAllPacks[i].pricePt*/
									 + '</label>');// + subPackVar + '</li>');
							   
							   temp2.append(subPackVar);
							   temp.append(temp2);
						  }
					  }
				  

					  /*secondarybasePackAmountTrai1=0;
					   secondarybasePackAmountTrai2=0;
					   secondarybasePackAmountTrai3=0;*/
					  //old
					  //finalAmountTrai=basePackAmountTrai+AddPrice+secondarybasePackAmountTrai1+secondarybasePackAmountTrai2+secondarybasePackAmountTrai3;
					  finalAmountTrai=basePackAmountTrai+AddPrice;
					 
					  $('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
					  
					   $('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');
				  

					
				
					sumAddOn_tatasky=0;
					var pricePointTataskyPackage=[];
					$('#TataskyDropdwnDiv_etsk input:checked').each(function() {
						pricePointTataskyPackage.push(this.value);   	
					});
					for (var i=0;i<pricePointTataskyPackage.length;i++)
					{
						if(pricePointTataskyPackage[i]=="")
						{
							pricePointTataskyPackage[i]=0;
						}
						sumAddOn_tatasky += parseFloat(pricePointTataskyPackage[i]);
						
					}
				
					
					valueRechargePopulate=parseFloat(valueRechargePopulate)+parseFloat(sumAddOn_tatasky);
					
				
					if(valueRechargePopulate<=0)
					{
						valueRechargePopulate=0;
					}
					
					
					$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(finalAmountTrai);
					$(".ui-li-count").css("display","none");
					
					
					
				});
			   
			   $('#BroadcastDropdwnDiv_etsk').on('change', '[type=checkbox]', function() {
				   
				   $("#TSAccSetUpPackSel_Save_etsk").hide();
				   $("#TSAccSetUpPackSel_Save_rental_etsk").show();
					
					$('#BroadcastDropdwnDiv_etsk input:checked').each(function() {
						
						selectedAllPacks.push(this.name);
						/*bingeplus change starts suresh*/
						selectedAllPacksCategoryETSK.push(this.name + "~"+$("#TSAccSetUpPackSel_PackName_Broadcast_etsk").val());
						/*bingeplus change ends suresh*/
						
					});
					
					$('#BroadcastDropdwnDiv_etsk input:not(:checked)').each(function() {
						 
						var index = selectedAllPacks.indexOf(this.name); 
						if (index !== -1) {
							selectedAllPacks.splice(index, 1);
							/*bingeplus change starts suresh*/
							selectedAllPacksCategoryETSK.splice(index, 1);
							/*bingeplus change ends suresh*/
						}
						
					});
					
					var selectedAllUniquePacks = [];
					$.each(selectedAllPacks, function(i, el){
						if($.inArray(el, selectedAllUniquePacks) === -1) selectedAllUniquePacks.push(el);
					});
					
					
					/*bingeplus change starts suresh*/
					var selectedAllPacksCategoryUniquePacksETSK = [];
					$.each(selectedAllPacksCategoryETSK, function(i, elCt){
						if($.inArray(elCt, selectedAllPacksCategoryUniquePacksETSK) === -1) selectedAllPacksCategoryUniquePacksETSK.push(elCt);
					});
					
					selectedAllPacksCategoryETSK=[];
					for(var k=0;k<selectedAllPacksCategoryUniquePacksETSK.length;k++){
						selectedAllPacksCategoryETSK.push(selectedAllPacksCategoryUniquePacksETSK[k]);
					}
					/*bingeplus change ends suresh*/
					
					
					selectedAllPacks=[];
					
					for(var k=0;k<selectedAllUniquePacks.length;k++){
						selectedAllPacks.push(selectedAllUniquePacks[k]);
					}
					
					
					$('#selctedPacksDisplayPrimaryAndRepush_etsk').empty();
					var temp=$('<ul data-role="listview"  >');
					  //var temp="";
					var AddPrice=0;
					  for(var i = 0; i < selectedAllPacks.length; i++)
					  {
						  
						  
						  if(i==0){
							  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
							  
						  }else{
						  
							  var x=selectedAllPacks[i].split("-");
							
							  /* CR-54377 bingeplus code starts */
							  pricCalcFoundbingeplusPric = false;
				
								for(var bplusselectindex=0;bplusselectindex<fBingeListsplit.length;bplusselectindex++){
									if(fBingeListsplit[bplusselectindex]==selectedAllPacksCategoryETSK[i].split('~')[1]) {
										pricCalcFoundbingeplusPric = true;
									}
								}
								
								if(boxx == bingeplus_box || boxTypeForRepush == bingeplus_box)
								{
									pricCalcFoundbingeplusPric = false;
								}
								if(!(pricCalcFoundbingeplusPric))
								{
									AddPrice=parseFloat(AddPrice)+parseFloat(x[x.length-1].substring(4, x[x.length-1].length));
								}
								toViewPrimPackPriceGlb=AddPrice;
							 /* CR-54377 bingeplus code ends */  
							
							  
							   var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
							   if(subPackStore[selectedAllPacks[i]]) {
								   for(var subPack in subPackStore[selectedAllPacks[i]]) {
									   subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
								   }
							   }
							   subPackVar += '</div>';
			   
							   var temp2 = $('<li class="item SelectedPacksPopular">');
			   
								 temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
										 + selectedAllPacks[i]+
										   '" name="'
										   + selectedAllPacks[i]
										   + '" data-theme="c" id="Broadcast-ID-'+selectedAllPacks[i]+'"><label for="Broadcast-ID-'+selectedAllPacks[i]+'" style="color:black;">'
									 +selectedAllPacks[i]
										 /*+" - Rs. "
										   +selectedAllPacks[i].pricePt*/
									 + '</label>');// + subPackVar + '</li>');
							   
							   temp2.append(subPackVar);
							   temp.append(temp2);
						  }
					  }
					  
					   

//						  	secondarybasePackAmountTrai1=0;
//						  	 secondarybasePackAmountTrai2=0;
//						  	 secondarybasePackAmountTrai3=0;
					  //old
					  //finalAmountTrai=basePackAmountTrai+AddPrice+secondarybasePackAmountTrai1+secondarybasePackAmountTrai2+secondarybasePackAmountTrai3;
					  finalAmountTrai=basePackAmountTrai+AddPrice;  
					   
				   
					  $('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
					  
					   $('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');
					  
					
					   sumAddOn_broadcast=0;
					
					var pricePointBroadcastPackage=[];
					$('#BroadcastDropdwnDiv_etsk input:checked').each(function() {
						pricePointBroadcastPackage.push(this.value);
						
					});
					for (var i=0;i<pricePointBroadcastPackage.length;i++)
					{
						if(pricePointBroadcastPackage[i]=="")
						{
							pricePointBroadcastPackage[i]=0;
						}
						sumAddOn_broadcast += parseFloat(pricePointBroadcastPackage[i]);
						
					}
					
					
					valueRechargePopulate=parseFloat(valueRechargePopulate)+parseFloat(sumAddOn_broadcast);
					
					
					if(valueRechargePopulate<=0)
					{
						valueRechargePopulate=0;
					}
					
					
					$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(finalAmountTrai);
					$(".ui-li-count").css("display","none");
					
				
					
				});
			   
			   $('#AlacarteDropdwnDiv_etsk').on('change', '[type=checkbox]', function() {
				  
				   $("#TSAccSetUpPackSel_Save_etsk").hide();
				   $("#TSAccSetUpPackSel_Save_rental_etsk").show();
					
					$('#AlacarteDropdwnDiv_etsk input:checked').each(function() {
					
						selectedAllPacks.push(this.name);
						/*bingeplus change starts suresh*/
						selectedAllPacksCategoryETSK.push(this.name + "~"+$("#TSAccSetUpPackSel_PackName_Alacarte_etsk").val());
						/*bingeplus change ends suresh*/
						
			
					});
					
					$('#AlacarteDropdwnDiv_etsk input:not(:checked)').each(function() {
						 
						var index = selectedAllPacks.indexOf(this.name); 
						if (index !== -1) {
							//alert("index="+index);
							selectedAllPacks.splice(index, 1);
							/*bingeplus change starts suresh*/
							selectedAllPacksCategoryETSK.splice(index, 1);
							/*bingeplus change ends  suresh*/
						}
						 
					});
					
					var selectedAllUniquePacks = [];
					$.each(selectedAllPacks, function(i, el){
						if($.inArray(el, selectedAllUniquePacks) === -1) selectedAllUniquePacks.push(el);
					});
					
					
					/*bingeplus change starts suresh*/
					var selectedAllPacksCategoryUniquePacksETSK = [];
					$.each(selectedAllPacksCategoryETSK, function(i, elCt){
						if($.inArray(elCt, selectedAllPacksCategoryUniquePacksETSK) === -1) selectedAllPacksCategoryUniquePacksETSK.push(elCt);
					});
					
					selectedAllPacksCategoryETSK=[];
					for(var k=0;k<selectedAllPacksCategoryUniquePacksETSK.length;k++){
						selectedAllPacksCategoryETSK.push(selectedAllPacksCategoryUniquePacksETSK[k]);
					}
					/*bingeplus change ends suresh*/
					
					
					selectedAllPacks=[];
					
					for(var k=0;k<selectedAllUniquePacks.length;k++){
						selectedAllPacks.push(selectedAllUniquePacks[k]);
					}
					
					
					$('#selctedPacksDisplayPrimaryAndRepush_etsk').empty();
					var temp=$('<ul data-role="listview"  >');
					  //var temp="";
					var AddPrice=0;
					
					  for(var i = 0; i < selectedAllPacks.length; i++)
					  {
						  
						  
						  if(i==0){
							  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
							  
						  }else{
						  
							  var x=selectedAllPacks[i].split("-");
							  
							   /* CR-54377 bingeplus code starts */
							   pricCalcFoundbingeplusPric = false;
						
							   for(var bplusselectindex=0;bplusselectindex<fBingeListsplit.length;bplusselectindex++){
								   if(fBingeListsplit[bplusselectindex]==selectedAllPacksCategoryETSK[i].split('~')[1]) {
									   pricCalcFoundbingeplusPric = true;
								   }
							   }
							   
							   if(boxx == bingeplus_box || boxTypeForRepush == bingeplus_box)
								{
									pricCalcFoundbingeplusPric = false;
								}
							   if(!(pricCalcFoundbingeplusPric))
							   {
									AddPrice=parseFloat(AddPrice)+parseFloat(x[x.length-1].substring(4, x[x.length-1].length));
							   }
							   toViewPrimPackPriceGlb=AddPrice;
						   /* CR-54377 bingeplus code ends */
							   
							   
							 
							   var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
							   if(subPackStore[selectedAllPacks[i]]) {
								   for(var subPack in subPackStore[selectedAllPacks[i]]) {
									   subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
								   }
							   }
							   subPackVar += '</div>';
			   
							   var temp2 = $('<li class="item SelectedPacksPopular">');
			   
								 temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
										 + selectedAllPacks[i]+
										   '" name="'
										   + selectedAllPacks[i]
										   + '" data-theme="c" id="Alacarte-ID-'+selectedAllPacks[i]+'"><label for="Alacarte-ID-'+selectedAllPacks[i]+'" style="color:black;">'
									 +selectedAllPacks[i]
										 /*+" - Rs. "
										   +selectedAllPacks[i].pricePt*/
									 + '</label>');// + subPackVar + '</li>');
							   
							   temp2.append(subPackVar);
							   temp.append(temp2);
						  }
					  }
					  
					  /*secondarybasePackAmountTrai1=0;
					   secondarybasePackAmountTrai2=0;
					   secondarybasePackAmountTrai3=0;*/
					  //old
				  //	finalAmountTrai=basePackAmountTrai+AddPrice+secondarybasePackAmountTrai1+secondarybasePackAmountTrai2+secondarybasePackAmountTrai3;
					  finalAmountTrai=basePackAmountTrai+AddPrice;	  
					  $('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
					  
					   $('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');
				  
					
					 sumAddOn_alacarte=0;
					var pricePointAlacartePackage=[];
					$('#AlacarteDropdwnDiv_etsk input:checked').each(function() {
						pricePointAlacartePackage.push(this.value);   	
					});
					for (var i=0;i<pricePointAlacartePackage.length;i++)
					{
						if(pricePointAlacartePackage[i]=="")
						{
							pricePointAlacartePackage[i]=0;
						}
					
						sumAddOn_alacarte += parseFloat(pricePointAlacartePackage[i]); //<--- Use a parseInt to cast it or use parseFloat
					}
				
					
					valueRechargePopulate=parseFloat(valueRechargePopulate)+parseFloat(sumAddOn_alacarte);
					
				
					if(valueRechargePopulate<=0)
					{
						valueRechargePopulate=0;
					}
					$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(finalAmountTrai);
					$(".ui-li-count").css("display","none");
					
				});
			/*Binge plus  payable cr starts*/
				$('#BingeplusDropdwnDiv_etsk').on('change', '[type=checkbox]', function() {
				  
					$("#TSAccSetUpPackSel_Save_etsk").hide();
					$("#TSAccSetUpPackSel_Save_rental_etsk").show();
					bingeplusselectedpacks=[];
					 $('#BingeplusDropdwnDiv_etsk input:checked').each(function() {
					 
						 selectedAllPacks.push(this.name);

						 /*bingeplus change starts suresh*/
						selectedAllPacksCategoryETSK.push(this.name + "~"+$("#TSAccSetUpPackSel_PackName_Bingeplus_etsk").val());
						/*bingeplus change ends suresh*/

						 selectedBingeplusPacks.push(this.name);
						 for(i=0;i<selectedAllPacks.length;i++){
							if(i == 0){
								bingeplusselectedpacks=[];
								
								continue;
							}
							else{
								bingeplusselectedpacks.push(selectedAllPacks[i]);
							}
						}
						// bingeplusselectedpacks.pushselectedBingeplusPacks[1];
						 
			 
					 });
					 
					 //ignore this section--
					 $('#BingeplusDropdwnDiv_etsk input:not(:checked)').each(function() {
						  
						 var index = selectedAllPacks.indexOf(this.name); 
						 if (index !== -1) {
							 //alert("index="+index);
							 selectedAllPacks.splice(index, 1);
							 /*bingeplus change starts suresh*/
							selectedAllPacksCategoryETSK.splice(index, 1);
							/*bingeplus change ends suresh*/
						 }
						  
					 });
					 
					 var selectedAllUniquePacks = [];
					 $.each(selectedAllPacks, function(i, el){
						 if($.inArray(el, selectedAllUniquePacks) === -1) selectedAllUniquePacks.push(el);
					 });
					 

					 /*bingeplus change starts suresh*/
					var selectedAllPacksCategoryUniquePacksETSK = [];
					$.each(selectedAllPacksCategoryETSK, function(i, elCt){
						if($.inArray(elCt, selectedAllPacksCategoryUniquePacksETSK) === -1) selectedAllPacksCategoryUniquePacksETSK.push(elCt);
					});
					
					selectedAllPacksCategoryETSK=[];
					for(var k=0;k<selectedAllPacksCategoryUniquePacksETSK.length;k++){
						selectedAllPacksCategoryETSK.push(selectedAllPacksCategoryUniquePacksETSK[k]);
					}
					/*bingeplus change ends suresh*/
					 
					 selectedAllPacks=[];
					 
					 for(var k=0;k<selectedAllUniquePacks.length;k++){
						 selectedAllPacks.push(selectedAllUniquePacks[k]);
					 }
					 
					 
					 $('#selctedPacksDisplayPrimaryAndRepush_etsk').empty();
					 var temp=$('<ul data-role="listview"  >');
					   //var temp="";
					 var AddPrice=0;
					 
					   for(var i = 0; i < selectedAllPacks.length; i++)
					   {
						   
						   
						   if(i==0){
							   temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
							   
						   }else{
						   
							   var x=selectedAllPacks[i].split("-");
							   
							   /* CR-54377 bingeplus code starts */
							   pricCalcFoundbingeplusPric = false;
				
							   for(var bplusselectindex=0;bplusselectindex<fBingeListsplit.length;bplusselectindex++){
								   if(fBingeListsplit[bplusselectindex]==selectedAllPacksCategoryETSK[i].split('~')[1]) {
									   pricCalcFoundbingeplusPric = true;
								   }
							   }

								if(boxx==bingeplus_box || boxTypeForRepush==bingeplus_box)
								{
									AddPrice=parseFloat(AddPrice)+parseFloat(x[x.length-1].substring(4, x[x.length-1].length));
								}
								else
								{
									 if(!pricCalcFoundbingeplusPric)
									 {
										AddPrice=parseFloat(AddPrice)+parseFloat(x[x.length-1].substring(4, x[x.length-1].length));
									 }
								}
								toViewPrimPackPriceGlb=AddPrice;
								/* CR-54377 bingeplus code ends */

								var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
								if(subPackStore[selectedAllPacks[i]]) {
									for(var subPack in subPackStore[selectedAllPacks[i]]) {
										subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
									}
								}
								subPackVar += '</div>';
				
								var temp2 = $('<li class="item SelectedPacksPopular">');
				
								  temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
										  + selectedAllPacks[i]+
											'" name="'
											+ selectedAllPacks[i]
											+ '" data-theme="c" id="Alacarte-ID-'+selectedAllPacks[i]+'"><label for="Alacarte-ID-'+selectedAllPacks[i]+'" style="color:black;">'
									  +selectedAllPacks[i]
										  /*+" - Rs. "
											+selectedAllPacks[i].pricePt*/
									  + '</label>');// + subPackVar + '</li>');
								
								temp2.append(subPackVar);
								temp.append(temp2);
						   }
					   }
					   
					   /*secondarybasePackAmountTrai1=0;
						secondarybasePackAmountTrai2=0;
						secondarybasePackAmountTrai3=0;*/
					   //old
				   //	finalAmountTrai=basePackAmountTrai+AddPrice+secondarybasePackAmountTrai1+secondarybasePackAmountTrai2+secondarybasePackAmountTrai3;
					   finalAmountTrai=basePackAmountTrai+AddPrice;	  
					   $('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
					   
						$('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');
				   
					 
						sumAddOn_bingeplus=0;
					 var pricePointBingeplusPackage=[];
					 $('#BingeplusDropdwnDiv_etsk input:checked').each(function() {
						pricePointBingeplusPackage.push(this.value);   	
					 });
					 for (var i=0;i<pricePointBingeplusPackage.length;i++)
					 {
						 if(pricePointBingeplusPackage[i]=="")
						 {
							pricePointBingeplusPackage[i]=0;
						 }
					 
						 sumAddOn_bingeplus += parseFloat(pricePointBingeplusPackage[i]); //<--- Use a parseInt to cast it or use parseFloat
					 }
				 
					 
					 valueRechargePopulate=parseFloat(valueRechargePopulate)+parseFloat(sumAddOn_bingeplus);
					 
				 
					 if(valueRechargePopulate<=0)
					 {
						 valueRechargePopulate=0;
					 }
					 $("#TSAccSetUpPackSel_RechargeAmount_etsk").val(finalAmountTrai);
					 $(".ui-li-count").css("display","none");
					 
				 });
			 
			/*Binge plus  payable cr ends*/
				 //ignore this sectionfinal
			   $('#BingeDropdwnDiv_etsk').on('change', '[type=checkbox]', function() {  
				 
				   $("#TSAccSetUpPackSel_Save_etsk").hide();
				   $("#TSAccSetUpPackSel_Save_rental_etsk").show();
					
					$('#BingeDropdwnDiv_etsk input:checked').each(function() {
						
						bingeSelected="Y";
						
						selectedAllPacks.push(this.name);
						/*bingeplus change starts suresh*/
						selectedAllPacksCategoryETSK.push(this.name + "~"+$("#TSAccSetUpPackSel_PackName_Bingeplus_etsk").val());
						/*bingeplus change ends suresh*/
						
					});
					
					$('#PopularDropdwnDiv_etsk input:not(:checked)').each(function() {
						bingeSelected="N";
						
						var index = selectedAllPacks.indexOf(this.name);
						if (index !== -1) {
							selectedAllPacks.splice(index, 1);
							/*bingeplus change starts suresh*/
							selectedAllPacksCategoryETSK.splice(index, 1);
							/*bingeplus change ends suresh*/
						}
					});
					
					var selectedAllUniquePacks = [];
				
					$.each(selectedAllPacks, function(i, el){
						
						if($.inArray(el, selectedAllUniquePacks) === -1) selectedAllUniquePacks.push(el);
					});
					
					 /*bingeplus change starts suresh*/
					 var selectedAllPacksCategoryUniquePacksETSK = [];
					 $.each(selectedAllPacksCategoryETSK, function(i, elCt){
						 if($.inArray(elCt, selectedAllPacksCategoryUniquePacksETSK) === -1) selectedAllPacksCategoryUniquePacksETSK.push(elCt);
					 });
					 
					 selectedAllPacksCategoryETSK=[];
					 for(var k=0;k<selectedAllPacksCategoryUniquePacksETSK.length;k++){
						 selectedAllPacksCategoryETSK.push(selectedAllPacksCategoryUniquePacksETSK[k]);
					 }
					 /*bingeplus change ends suresh*/

					selectedAllPacks=[];
					
					for(var k=0;k<selectedAllUniquePacks.length;k++){
						selectedAllPacks.push(selectedAllUniquePacks[k]);
					}
					
					
					$('#selctedPacksDisplayPrimaryAndRepush_etsk').empty();
					var temp=$('<ul data-role="listview"  >');
					  //var temp="";
					 var AddPrice=0;
					  for(var i = 0; i < selectedAllPacks.length; i++)
					  {	
						  if(i==0){
							  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
							  
						  }else{
							  
							  var x=selectedAllPacks[i].split("-");
							  //alert("x"+JSON.stringify(x));
							 //ignore this sectionfinal
							if(boxx==bingeplus_box || boxTypeForRepush==bingeplus_box)
							{
							   AddPrice=parseFloat(AddPrice)+parseFloat(x[x.length-1].substring(4, x[x.length-1].length));
							}
							toViewPrimPackPriceGlb=AddPrice;
							/* CR-54377 bingeplus code ends */
							   //alert("AddPrice"+AddPrice);
							   var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
							   if(subPackStore[selectedAllPacks[i]]) {
								   for(var subPack in subPackStore[selectedAllPacks[i]]) {
									   subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
								   }
							   }
							   subPackVar += '</div>';
			   
							   var temp2 = $('<li class="item SelectedPacksPopular">');
			   
								 temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
										 + selectedAllPacks[i]+
										   '" name="'
										   + selectedAllPacks[i]
										   + '" data-theme="c" id="Binge-ID-'+selectedAllPacks[i]+'"><label for="Binge-ID-'+selectedAllPacks[i]+'" style="color:black;">'
									 +selectedAllPacks[i]
										 /*+" - Rs. "
										   +selectedAllPacks[i].pricePt*/
									 + '</label>');// + subPackVar + '</li>');
							   
							   temp2.append(subPackVar);
							   temp.append(temp2);
						  }
				  
							  
					  }
					  
					   

					  /*secondarybasePackAmountTrai1=0;
					   secondarybasePackAmountTrai2=0;
					   secondarybasePackAmountTrai3=0;*/
					  //old
					  //finalAmountTrai=basePackAmountTrai+AddPrice+secondarybasePackAmountTrai1+secondarybasePackAmountTrai2+secondarybasePackAmountTrai3;
					  finalAmountTrai=basePackAmountTrai+AddPrice;
					  $('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
					  
					   $('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');
					  
					 sumAddOn_popular=0;
					var pricePointBingePackage=[];
					$('#BingeDropdwnDiv_etsk input:checked').each(function() {
						pricePointBingePackage.push(this.value);   	
					});
					for (var i=0;i<pricePointBingePackage.length;i++)
					{
						if(pricePointBingePackage[i]=="")
						{
							pricePointBingePackage[i]=0;
						}
						sumAddOn_popular += parseFloat(pricePointBingePackage[i]);
					}
					
					
					valueRechargePopulate=parseFloat(valueRechargePopulate)+parseFloat(sumAddOn_popular);
					
					if(valueRechargePopulate<=0)
					{
						valueRechargePopulate=0;
					}
					
					
					$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(finalAmountTrai);
					$(".ui-li-count").css("display","none");
					
					
				});
					   
			
			   $(document).on('click', '#TSAccSetUpPackSel_Save_rental_etsk',function(e){
				/*Binge plus  payable cr starts*/
				if(boxx == bingeplus_box || boxx2 == bingeplus_box|| boxx3 == bingeplus_box || boxx4 == bingeplus_box || boxTypeForRepush == bingeplus_box || boxTypeForRepush1 == bingeplus_box || boxTypeForRepush2 == bingeplus_box || boxTypeForRepush3 == bingeplus_box) {
					
					
					
					var foundbingeplus = false;
					/*
					for(var bingeplusIndex=0;bingeplusIndex<selectedAllPacksCategoryETSK.length;bingeplusIndex++){
						for(var i=0;i<notapplicable_bingeplusbox.length;i++){
							if($("#TSAccSetUpDetails_offers_etsk").val() == notapplicable_bingeplusbox[i] ){
								fselected_box= notapplicable_bingeplusbox[i];
								foundbingeplus = true;
								console.log(fselected_box);
								break;
							}
							else{
								for(var bplusselectindex=0;bplusselectindex<fBingeListsplit.length;bplusselectindex++){
									if(fBingeListsplit[bplusselectindex]==selectedAllPacksCategoryETSK [bingeplusIndex].split('~')[1]) {
										foundbingeplus = true;
										break;
									}
								}
					
							}
						}
					}
					*/
					for(var bingeplusIndex=0;bingeplusIndex<selectedAllPacksCategoryETSK.length;bingeplusIndex++){
								for(var bplusselectindex=0;bplusselectindex<fBingeListsplit.length;bplusselectindex++){
									if(fBingeListsplit[bplusselectindex]==selectedAllPacksCategoryETSK[bingeplusIndex].split('~')[1]) {
										foundbingeplus = true;
										break;
									}
								}
					}

					foundNotAppbingeplus=false;
					for(var bingeplusIndex=0;bingeplusIndex<selectedAllPacksCategoryETSK.length;bingeplusIndex++){
						for(var NotAppbplusselectindex=0;NotAppbplusselectindex<notapplicable_bingeplusbox.length;NotAppbplusselectindex++){
							if(notapplicable_bingeplusbox[NotAppbplusselectindex]==selectedAllPacksCategoryETSK[bingeplusIndex].split('~')[1]) {
								foundNotAppbingeplus = true;
								break;
							}
						}
					}
					
					if(!foundNotAppbingeplus){
						if(!foundbingeplus){
							$("#bingeplusBoxId_etsk").show();
							showAlert("alert", Messages.bingepluspack);
							return;
						}
					}
					else
					{
						if(foundNotAppbingeplus && foundbingeplus)
						{
							
							showAlert("alert", Messages.bingeNetflixAndbingepluspack);
							return;
						}
					}
				
				} 
				/*Binge plus  payable cr ends*/

				   accountSetupEtskObj.createAccount(e);
				
				});			
			
			
			   accountSetupEtskFunc.prototype.createAccount = function(e){
					
					
					tempNCFValue=0;
					/*secondarybasePackAmountTrai1=0;
					secondarybasePackAmountTrai2=0;
					secondarybasePackAmountTrai3=0;*/
					//old
					//finalAmountTrai=parseFloat(finalAmountTrai)-parseFloat(tempNCFValue)-parseFloat(secondarybasePackAmountTrai1)-parseFloat(secondarybasePackAmountTrai2)-parseFloat(secondarybasePackAmountTrai3);
					finalAmountTrai=parseFloat(finalAmountTrai)-parseFloat(tempNCFValue);		
					e.stopImmediatePropagation();
					var parameters = ["checkRentalFlag"];
					accountSetupEtskObj.checkRentalPackFlag(configObj.adapter.EAIAdapter, configObj.procedure.docheckRentalPackFlag, parameters);
						
				};
				accountSetupEtskFunc.prototype.checkRentalPackFlag = function(adapterName, procedureName, parameters){
					
					serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.docheckRentalPackFlagetskservice);
				};

				accountSetupEtskFunc.prototype.checkRentalPackFlagSuccess = function(res){
					
					
					$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
					$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
					
					
					if (ocsFlag=='Y')

					{

					$("#TSPrefereddate_etsk").show();
					$("#slotDateId_etsk").show();
					var minDate = disableDate(dtToday);
					var postDatePrimary = new Date();
					postDatePrimary.setDate(postDatePrimary.getDate() + 29);	
					//console.log("postprimary:"+postDatePrimary);
					maxDatePrimary = disableDate(postDatePrimary);
					$('#slotDateId_etsk').attr('min', minDate);
					$('#slotDateId_etsk').attr('max', maxDatePrimary);
					$("#TSprimaryslot_etsk").hide();
					$("#TSprimaryslotsfield_etsk").hide();
					$("#Tsavailableslots_etsk").hide();
					
					$("#TSDemoAccSetUpPackSel_etsk").show();
					$("#TSDemoAccSetUpPackSel").hide();

					}
					else
				{		
					//console.log("els cond");

					
					$("#TSPrefereddate_etsk").hide();
					$("#TSprimaryslot_etsk").hide();
					$("#slotDateId_etsk").hide();
					$("#TSprimaryslotsfield_etsk").hide();
					$("#Tsavailableslots_etsk").hide();
					$("#TSDemoAccSetUpPackSel_etsk").show();
					/*etsk multi tv CR starts*/
					$("#ViewFinalSumm_Etsk").show();
					
					
					/*etsk multi tv CR ends*/
					$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').show();
					$('#TSAccSetUpPackSel_RechargeAmount_etsk').show();

				} 
					
					
					var checkRentalFlags=res.CheckRentalFlag;

					var packPriceFlexi = 0;
					
					if(checkRentalFlags=="Y"){
						
						var packValidate=screenThreeSelf1etsk.validateFields();
					
						if(packValidate==true){
							$("div").scrollTop(1300);
							var subscriberId=subscriberID;
						
							var addOnPackageDatas=[];
							var selectedPcaksTogetRentalArray=[];
							selectedPcaksTogetRentalArray.push(screenThreeSelf1etsk.packageName);
							for(var k=0;k<popularPacksSelectedDetails.length;k++){
								selectedPcaksTogetRentalArray.push(popularPacksSelectedDetails[k]);
								addOnPackageDatas.push(popularPacksSelectedDetails[k]);
							}
							
							for(var l=0;l<tataskyPacksSelectedDetails.length;l++){
								selectedPcaksTogetRentalArray.push(tataskyPacksSelectedDetails[l]);
								addOnPackageDatas.push(tataskyPacksSelectedDetails[l]);
								
							}
							for(var m=0;m<broadcastPacksSelectedDetails.length;m++){
								selectedPcaksTogetRentalArray.push(broadcastPacksSelectedDetails[m]);
								addOnPackageDatas.push(broadcastPacksSelectedDetails[m]);
							}
							for(var n=0;n<alacartePacksSelectedDetails.length;n++){
								selectedPcaksTogetRentalArray.push(alacartePacksSelectedDetails[n]);
								addOnPackageDatas.push(alacartePacksSelectedDetails[n]);
								
							}
							/*Binge plus  payable cr starts*/
							for(var n=0;n<bingeplusPacksSelectedDetails.length;n++){
								selectedPcaksTogetRentalArray.push(bingeplusPacksSelectedDetails[n]);
								addOnPackageDatas.push(bingeplusPacksSelectedDetails[n]);
								
							}
							/*Binge plus  payable cr ends*/
							
							
							
							
							var selectedPcaksTogetRentalUniqueArray = [];
							$.each(selectedPcaksTogetRentalArray, function(i, el){
								if($.inArray(el, selectedPcaksTogetRentalUniqueArray) === -1) selectedPcaksTogetRentalUniqueArray.push(el);
							});
							
							
							addOnPackageData = [];
							$.each(addOnPackageDatas, function(i, el){
								if($.inArray(el, addOnPackageData) === -1) addOnPackageData.push(el);
							});
							
							var tempSelectedPacksArray=selectedAllPacks;
							
							var finalValidatedPacksArray=[];
						
							//var tempArray=[];
							var tempSelectedPack=[];
							var validationPack="";
							for(var i=0;i<tempSelectedPacksArray.length;i++){
								if(i==0){
									finalValidatedPacksArray.push(tempSelectedPacksArray[i]);
								}else{
									
									tempSelectedPack=selectedAllPacks[i].split("~");
									var test=tempSelectedPack[0].replace(/(.*?) Rs.*/i, "$1");
									//alert(infoFinalDetails.replace(/(.*?) Rs.*/i, "$1")); 

									packPriceFlexi+=parseFloat(tempSelectedPack[0].split('Rs. ')[1]);


									validationPack=test.substring(0, test.length-2);
									//validationPack=tempSelectedPack[0].substring(0, tempSelectedPack[0].length-1);
									finalValidatedPacksArray.push(validationPack);
									//end
									var tempSubPack = subPackStore[selectedAllPacks[i]];
									if(tempSubPack)
										for(var subPack in tempSubPack)
											finalValidatedPacksArray.push(tempSubPack[subPack].PACK_NAME);					
								}
								
								
							}
					
							if(repushETSK=="Repush")
							{
								
								
						//doGetRentlPackETSK(subscriberId,selectedPcaksTogetRentalUniqueArray,boxType,bookingFormNumber,userName)   
								
							//CR# 29066
							var parameters = [subscriberId,finalValidatedPacksArray,boxTypeForRepush,bookingFormNumber,getETSKLoginUserName(),offers_etsk_selected,packPriceFlexi];
							//end	
						//	var parameters = [subscriberId,finalValidatedPacksArray,boxTypeForRepush,bookingFormNumber,getETSKLoginUserName()];
							accountSetupEtskObj.getRentalPack(configObj.adapter.HttpETSKAdapter, configObj.procedure.doGetRentlPackETSK, parameters);
							}
							else {

					var boxType=$('#TSAccSetUpDetails_Box_etsk').val();
							//CR# 29066
							var parameters = [subscriberId,finalValidatedPacksArray,boxType,bookingFormNumber,getETSKLoginUserName(),offers_etsk_selected,packPriceFlexi];
							//var parameters = [subscriberId,finalValidatedPacksArray,boxType,bookingFormNumber,getETSKLoginUserName()];
							accountSetupEtskObj.getRentalPack(configObj.adapter.HttpETSKAdapter, configObj.procedure.doGetRentlPackETSK, parameters);
							}
						} else {
							$("#TSDemoAccSetUpPackSel_etsk").hide();
							$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
							$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
							showAlert("error", Messages.noPackForFilter);
						}
					}
					else if(checkRentalFlags=="N"){
						
						var parameters = ["checkRentalFlagPrice"];
						accountSetupEtskObj.checkRentalPackFlagPrice(configObj.adapter.EAIAdapter, configObj.procedure.docheckRentalPackFlagPrice, parameters);
					}
						
				};		
			   
			   
				accountSetupEtskFunc.prototype.checkRentalPackFlagFailure = function(res){
					showAlert("error",res.errorMessage);
				};
			
			
			//////
				accountSetupEtskFunc.prototype.checkRentalPackFlagPrice = function(adapterName, procedureName, parameters){
					serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.docheckRentalPackFlagPriceetskservice);
				};
				accountSetupEtskFunc.prototype.checkRentalPackFlagPriceSuccess = function(res){
					
					$('#TSDemoAccSetUpPackSel_etsk').hide();
					$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
					$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
					$("div").scrollTop(1600);
					var checkRentalFlagsPrice=res.CheckRentalFlagPrice; 
						var packValidate=screenThreeSelf1etsk.validateFields();
						
						if(ocsFlag==="Y"){


						preferedDate = $("#slotDateId_etsk").val();
						//console.log("Dateflagprice:"+preferedDate);
						if(!validationObj.isMandatory(preferedDate)){
							//console.log('validate');
							showAlert("alert",Messages.emptyprefereddate);
							return false;
							
						}
						}
						if(packValidate===true){
							 var subscriberId=subscriberID;
							
							
							
							var addOnPackageDatas=[];
							var selectedPcaksTogetRentalArray=[];
							selectedPcaksTogetRentalArray.push(screenThreeSelf1.packageName);
							for(var k=0;k<popularPacksSelectedDetails.length;k++){
								selectedPcaksTogetRentalArray.push(popularPacksSelectedDetails[k]);
							}
							
							for(var l=0;l<tataskyPacksSelectedDetails.length;l++){
								selectedPcaksTogetRentalArray.push(tataskyPacksSelectedDetails[l]);
								addOnPackageDatas.push(tataskyPacksSelectedDetails[l]);
								
							}
							for(var m=0;m<broadcastPacksSelectedDetails.length;m++){
								selectedPcaksTogetRentalArray.push(broadcastPacksSelectedDetails[m]);
								addOnPackageDatas.push(broadcastPacksSelectedDetails[m]);
							}
							for(var n=0;n<alacartePacksSelectedDetails.length;n++){
								selectedPcaksTogetRentalArray.push(alacartePacksSelectedDetails[n]);
								addOnPackageDatas.push(alacartePacksSelectedDetails[n]);
								
							}
							
							
							
							
							var selectedPcaksTogetRentalUniqueArray = [];
							$.each(selectedPcaksTogetRentalArray, function(i, el){
								if($.inArray(el, selectedPcaksTogetRentalUniqueArray) === -1) selectedPcaksTogetRentalUniqueArray.push(el);
							});
							
							
							 addOnPackageData = [];
							$.each(addOnPackageDatas, function(i, el){
								if($.inArray(el, addOnPackageData) === -1) addOnPackageData.push(el);
							});
							
							var checkRentalFlagsPrice=res.CheckRentalFlagPrice; 
							 
							//old
				// var finalrecharge=$("#TSAccSetUpPackSel_RechargeAmount_trai").val(Math.ceil(finalAmountTrai)+parseInt(checkRentalFlagsPrice)+(parseInt(secondarybasePackAmountTrai1)-parseInt(pricepointTSKPriceSec))+(parseInt(secondarybasePackAmountTrai2)-parseInt(pricepointTSKPriceSec2))+(parseInt(secondarybasePackAmountTrai3)-parseInt(pricepointTSKPriceSec3)));
							var finalrecharge=$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(Math.ceil(finalAmountTrai)+parseInt(checkRentalFlagsPrice));
							finalrecharge=finalrecharge.toString();
							 
							
							$(".ui-li-count").css("display","none");
							  
							   
							
								packPlusRentalPrice= Math.ceil(screenThreeSelf1.recharge);
								packPlusRentalPrice=packPlusRentalPrice.toString();
								
								var tempSelectedPacksArray=selectedAllPacks;
								
								var finalValidatedPacksArray=[];
							
								
								 var tempSelectedPack=[];
								 var validationPack="";
								for(var i=0;i<tempSelectedPacksArray.length;i++){
									if(i==0){
										finalValidatedPacksArray.push(tempSelectedPacksArray[i]);
									}else{
										
										
										tempSelectedPack=selectedAllPacks[i].split("~");
										var test=tempSelectedPack[0].replace(/(.*?) Rs.*/i, "$1");
										//alert(infoFinalDetails.replace(/(.*?) Rs.*/i, "$1")); 
										validationPack=test.substring(0, test.length-2);
										//validationPack=tempSelectedPack[0].substring(0, tempSelectedPack[0].length-1);
										finalValidatedPacksArray.push(validationPack);
										
									}
									
									
								}
								
								
								
							/*var parameters = [subscriberId,screenThreeSelf1.packageName,regionalPackageSiebelNameArray,finalValidatedPacksArray,
											  finalrecharge,getETSKLoginUserName(),dealerCode,typeUser,tskSerialNumber,orderID];
							messageRecharge = "An amount of Rs. "+finalrecharge+" will be deducted from your EVD account.";
							if(screenThreeSelf1.recharge=="") {
								accountSetupSelf1.pickPackAndWorkOrderCreationPrimary(configObj.adapter.EAIAdapter, configObj.procedure.pickPackAndWorkOrderCreationPrimary, parameters);
							}
							else {
								$("#TSAccSetUpLanding_traiPopupOk .ui-btn-text").text(selectedLang['confirm']);
								$("#TSAccSetUpLanding_traiPopupCancel .ui-btn-text").text(selectedLang['Modify']);
								$(".popupBtnLinkDiv .ui-btn-inner").css("padding", "7px 1px");//mgm
								if(userOS=="Windows"||userOS=="iOS"){
									$(".popupBtnLinkDiv #TSAccSetUpLanding_traiPopupOk .ui-btn-inner").css("padding", "7px 0px");
								}
								popUpCancelFlag = true;
								showAlert("confirm",messageRecharge,function(e){
									e.stopImmediatePropagation();
									$("#TSAccSetUpLanding_traiPopup").popup();
									$('#TSAccSetUpLanding_traiPopup').popup('close');
									$("#TSAccSetUpLanding_traiPopupOk .ui-btn-text").text(selectedLang['OK']);
									$("#TSAccSetUpLanding_traiPopupCancel .ui-btn-text").text(selectedLang['cancel']);
									$(".popupBtnLinkDiv .ui-btn-inner").css("padding", "7px 14px");
									accountSetupSelf1.pickPackAndWorkOrderCreationPrimary(configObj.adapter.EAIAdapter, configObj.procedure.pickPackAndWorkOrderCreationPrimary, parameters);
								});
							}*/
							
						}
				};
				accountSetupEtskFunc.prototype.checkRentalPackFlagPriceFailure = function(res){
					showAlert("error",res.errorMessage);
				};
			
				accountSetupEtskFunc.prototype.getRentalPack = function(adapterName, procedureName, parameters){
					//alert("service");
					serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.doGetRentlPackETSKservice);
				};
				accountSetupEtskFunc.prototype.getRentalPackSuccess = function(res){

					//added by akhil
					eTSKMinRechargeAmount=res.eTSKMinRechargeAmount;

					$("div").scrollTop(1600);
						$("#TSAccSetUpPackSel_Save_etsk").show();
						 $("#TSAccSetUpPackSel_Save_rental_etsk").hide();
						//Added by Tousif for cess cr
					//	 $("#TStextid_primary_kerala_cess_etsk").show();
						 cess_State_etsk = res.cessState;
						 cess_Percent_etsk = res.cess_Percent;
						 cessTextPrimary_etsk = res.cessText;
						 //end


						 if (ocsFlag=='Y')

						 {

						 $("#TSPrefereddate_etsk").show();
						 $("#slotDateId_etsk").show();
						 var minDate = disableDate(dtToday);
						 var postDatePrimary = new Date();
						 postDatePrimary.setDate(postDatePrimary.getDate() + 29);	
						 //console.log("postprimary:"+postDatePrimary);
						 maxDatePrimary = disableDate(postDatePrimary);
						 $('#slotDateId_etsk').attr('min', minDate);
						 $('#slotDateId_etsk').attr('max', maxDatePrimary);
						 $("#TSprimaryslot_etsk").hide();
						 $("#TSprimaryslotsfield_etsk").hide();
						 $("#Tsavailableslots_etsk").hide();
						 $("#TSDemoAccSetUpPackSel_etsk").show();

						// $("#TSDemoAccSetUpPackSel").hide();

						 }
						 else
					 {		
						 //console.log("els cond");
						 $("#TSPrefereddate_etsk").hide();
						 $("#TSprimaryslot_etsk").hide();
						 $("#slotDateId_etsk").hide();
						 $("#TSprimaryslotsfield_etsk").hide();
						 $("#Tsavailableslots_etsk").hide();
						$("#TSDemoAccSetUpPackSel_etsk").show();
						 $('#TSAccSetUpPackSel_GrandPriceLabel_etsk').show();
						 $('#TSAccSetUpPackSel_RechargeAmount_etsk').show();

					 }



					 if(res.eaiIssueFlag==="N"){
						 subscriberId=res.subscriberId;
						 var source=res.source;
						 var action=res.action;
						 var isAccountLevel=res.isAccountLevel;
						 var accountLvlPackDtls=res.accountLvlPackDtls;
						 var vcLvlPackDtls=res.vcLvlPackDtls;
						 var packageStr  = "";
						
						 var addtnlProductDetails=res.addtnlProductDetails;
						
						 /*var multiTvPackList=res.multiTvPackList;
						 var priceMultitv=res.priceMultitv;
						  packToAdd=res.packToAdd;*/

				//1 pin
				$("#addOnPacks_trai").show();
				$("#secletedPackagesid_etsk").show();
				$("#secletedPackagesid1_etsk").show();
				var vcLvlPackDtls=res.vcLvlPackDtls;
				i=0;
				$("#TSAccSetUpPackSel_RentalPrice_etsk").html(selectedLang['networkfeesrupees']+vcLvlPackDtls[i].packDtls[i].productPrice+"<br><br>"+selectedLang['channelCount']+" : "+vcLvlPackDtls[i].packDtls[i].numberOfChannels);
				/*etsk multi tv CR starts*/
				$("#NoB_PrimaryConn_Etsk").html(res.NoOfConnection);
				$("#PrimaryConnChannelCnt_Etsk").html(vcLvlPackDtls[i].packDtls[i].numberOfChannels);
				$("#rental_PrimaryConn_Etsk").html(vcLvlPackDtls[i].packDtls[i].productPrice);
				
				$("#kitPrice_PrimaryConn_Etsk").html(Math.ceil(parseInt($("#TSAccSetUpPackSel_PackName_etsk").val()) +parseFloat(res.tskValue)));
				
				

				$("#priBox_PrimaryConn_Etsk").html(res.PriBoxType);
				AddPriceViewSummaryEtskBrkUp=0;
				multiTvEtskPrice=0;
				//finalValidatedPacksArray
				
				var etskSecCnt=0;
				etskSecCnt=parseInt(res.NoOfConnection) - 1;
				finalMultiTVPacksArray=[];
				finalMultiTVPacksArray=res.multiTvPackList;
				$("#SecondaryPacksNames1_Etsk").empty();
				var listItem="";
				for(var k=0;k<finalMultiTVPacksArray.length;k++)
				{
					if(k==0)
					{
						var packname=finalMultiTVPacksArray[k].PackName;
						var packprice=finalMultiTVPacksArray[k].PackPrice;
						//alert("packname"+ JSON.stringify(packname));
						var listItem = "<li class='item'><h3>" + packname + "- Rs. "+packprice+" </h3></li>";
										$("#SecondaryPacksNames1_Etsk").append(listItem);
					}
					if(k==1)
					{
						var packname=finalMultiTVPacksArray[k].PackName;
						var packprice=finalMultiTVPacksArray[k].PackPrice;
						//alert("packname"+ JSON.stringify(packname));
						var listItem = "<li class='item'><h3>" + packname + "- Rs. "+packprice+" </h3></li>";
										$("#SecondaryPacksNames1_Etsk").append(listItem);
					}
				}

				
				for(var addPriceIndex = 0; addPriceIndex < selectedAllPacks.length; addPriceIndex++)
				{	
					if(addPriceIndex>0){
						
						var x=selectedAllPacks[addPriceIndex].split("-");
						//alert("x"+JSON.stringify(x));
						TmpPricCalcFoundbingeplusPric=false;
						for(var bplusselectindex=0;bplusselectindex<fBingeListsplit.length;bplusselectindex++){
							if(fBingeListsplit[bplusselectindex]==selectedAllPacksCategoryETSK[addPriceIndex].split('~')[1]) {
								TmpPricCalcFoundbingeplusPric=true;
							}
						}		

						if(!(TmpPricCalcFoundbingeplusPric && (boxx!=bingeplus_box || boxTypeForRepush!=bingeplus_box)))
						{
							AddPriceViewSummaryEtskBrkUp=parseFloat(AddPriceViewSummaryEtskBrkUp)+parseFloat(x[x.length-1].substring(4, x[x.length-1].length));
						}
						
					}
				}
				if(AddPriceViewSummaryEtskBrkUp !=0)
				{
					$("#contentPrice_PrimaryConn_Etsk").html(parseFloat(AddPriceViewSummaryEtskBrkUp).toFixed(2));
				}
				else
				{
					$("#contentPrice_PrimaryConn_Etsk").html(AddPriceViewSummaryEtskBrkUp);
				}

				if(toViewPrimPackPriceGlb !=0)
				{
					$("#contentPrice_PrimaryConn_Etsk").html(parseFloat(toViewPrimPackPriceGlb).toFixed(2));
				}
				else
				{
					$("#contentPrice_PrimaryConn_Etsk").html(toViewPrimPackPriceGlb);
				}
				toViewPrimPackPriceGlb=0;
				
			//	$("#contentPrice_PrimaryConn_Etsk").html(AddPriceViewSummaryEtskBrkUp);

				

				$("#secondaryBox1PriceBreakTrai_Etsk").hide();
				$("#secondaryBox2PriceBreakTrai_Etsk").hide();
				$("#secondaryBox3PriceBreakTrai_Etsk").hide();
				// $("#TSKPrice_PrimaryConn_Etsk").html(0/*parseFloat(res.tskValue)*/);
			//	multiTvEtskPrice=parseFloat(AddPriceViewSummaryEtskBrkUp);
			//	finalAmountTrai
			pricCalcFoundbingeplusPric = false;
			AddPriceViewSummaryEtskOnlyBingePlus=0;
			for(var bingeplusIndex=0;bingeplusIndex<selectedAllPacksCategoryETSK.length;bingeplusIndex++){
				for(var bplusselectindex=0;bplusselectindex<fBingeListsplit.length;bplusselectindex++){
					if(fBingeListsplit[bplusselectindex]==selectedAllPacksCategoryETSK[bingeplusIndex].split('~')[1]) {
						pricCalcFoundbingeplusPric = true;
						x=selectedAllPacksCategoryETSK[bingeplusIndex].split("-");
						AddPriceViewSummaryEtskOnlyBingePlus=parseFloat(AddPriceViewSummaryEtskOnlyBingePlus)+parseFloat(x[x.length-1].substring(4, x[x.length-1].length));
						
					}
				}
			}	

				//2 pins
				if(res.NoOfConnection == 2)
				{
					// $("#TSKPrice_PrimaryConn1_Etsk").html(0/*parseFloat(res.tskValue)*/);
					/*
					for(etskNtInd=0;etskNtInd<vcLvlPackDtls.length;etskNtInd++)
					{
						if(vcLvlPackDtls[etskNtInd].vcType == "Secondary")
						{
							for(packDtlsInd = 0;packDtlsInd< vcLvlPackDtls.packDtls.length;packDtlsInd++)
							{
								if(vcLvlPackDtls[etskNtInd].packDtls[packDtlsInd].productName.indexOf("Network") != -1)
								{
									$("#rental_PrimaryConn1_Etsk").html(vcLvlPackDtls[etskNtInd].packDtls[packDtlsInd].productPrice);
									break;
								}
							}
						}
					}
					*/
					$("#rental_PrimaryConn1_Etsk").html(res.secondNCFPrice);
					
					$("#kitPrice_PrimaryConn1_Etsk").html(res.multiTVAddBoxsPrice1);
				//	$("#contentPrice_PrimaryConn1_Etsk").html(AddPriceViewSummaryEtskBrkUp);
					if(pricCalcFoundbingeplusPric && (boxx2==bingeplus_box || boxTypeForRepush1==bingeplus_box))
					{
						
						multiTvEtskPrice=parseFloat(res.multiTVAddBoxsPrice1)+parseFloat(res.priceMultitv)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus);
						$("#contentPrice_PrimaryConn1_Etsk").html((parseFloat(res.secondPackPrice)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus)).toFixed(2));
					}
					else
					{
						$("#contentPrice_PrimaryConn1_Etsk").html(res.secondPackPrice);
						multiTvEtskPrice=parseFloat(res.multiTVAddBoxsPrice1)+parseFloat(res.priceMultitv);
					}
					
				//	$("#sec1Box_PrimaryConn1_Etsk").html(vcLvlPackDtls[1].boxType);
					
					$("#sec1Box_PrimaryConn1_Etsk").html(res.secondBoxType2);
					$("#secondaryBox1PriceBreakTrai_Etsk").show();
					
					$('#SecondaryPacksNames_Etsk').text((res.packToAdd)+ " * No. of connections " +(etskSecCnt)+" = Total Rs. "+(Math.ceil((parseFloat(res.multiTVAddBoxsPrice1))+(res.priceMultitv))));
					$("#MutiTVPacks_Etsk").show();
					$("#MutiTVPacksss1_Etsk").show();
				}
				
				//3 pins
				if(res.NoOfConnection == 3)
				{
					// $("#TSKPrice_PrimaryConn1_Etsk").html(0/*parseFloat(res.tskValue)*/);
					
					/*
					for(etskNtInd=0;etskNtInd<vcLvlPackDtls.length;etskNtInd++)
					{
						if(vcLvlPackDtls[etskNtInd].vcType == "Secondary")
						{
							for(packDtlsInd = 0;packDtlsInd< vcLvlPackDtls.packDtls.length;packDtlsInd++)
							{
								if(vcLvlPackDtls[etskNtInd].packDtls[packDtlsInd].productName.indexOf("Network") != -1)
								{
									$("#rental_PrimaryConn1_Etsk").html(vcLvlPackDtls[etskNtInd].packDtls[packDtlsInd].productPrice);
									break;
								}
							}
						}
					}
					*/
					$("#rental_PrimaryConn1_Etsk").html(res.secondNCFPrice);
					$("#kitPrice_PrimaryConn1_Etsk").html(res.multiTVAddBoxsPrice1);
					AddPriceViewSummaryEtskOnlyBingePlus3pinFinal=0;
				//	$("#contentPrice_PrimaryConn1_Etsk").html(AddPriceViewSummaryEtskBrkUp);
					if(pricCalcFoundbingeplusPric && (boxx2==bingeplus_box || boxTypeForRepush1==bingeplus_box))
					{
						
						AddPriceViewSummaryEtskOnlyBingePlus3pinFinal=parseFloat(AddPriceViewSummaryEtskOnlyBingePlus3pinFinal)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus);
						$("#contentPrice_PrimaryConn1_Etsk").html((parseFloat(res.secondPackPrice)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus)).toFixed(2));
					}
					else
					{
						$("#contentPrice_PrimaryConn1_Etsk").html(res.secondPackPrice);
						AddPriceViewSummaryEtskOnlyBingePlus3pinFinal=0;
					}
					
				//	$("#sec1Box_PrimaryConn1_Etsk").html(vcLvlPackDtls[1].boxType);

					// $("#TSKPrice_PrimaryConn2_Etsk").html(0/*parseFloat(res.tskValue)*/);
					/*
					for(etskNtInd=0;etskNtInd<vcLvlPackDtls.length;etskNtInd++)
					{
						if(vcLvlPackDtls[etskNtInd].vcType == "Secondary")
						{
							for(packDtlsInd = 0;packDtlsInd< vcLvlPackDtls.packDtls.length;packDtlsInd++)
							{
								if(vcLvlPackDtls[etskNtInd].packDtls[packDtlsInd].productName.indexOf("Network") != -1)
								{
									$("#rental_PrimaryConn2_Etsk").html(vcLvlPackDtls[etskNtInd].packDtls[packDtlsInd].productPrice);
									break;
								}
							}
						}
					}
					*/
					$("#rental_PrimaryConn2_Etsk").html(res.secondNCFPrice2);
					$("#kitPrice_PrimaryConn2_Etsk").html(res.multiTVAddBoxsPrice2);
				//	$("#contentPrice_PrimaryConn2_Etsk").html(AddPriceViewSummaryEtskBrkUp);
					$("#contentPrice_PrimaryConn2_Etsk").html(res.secondPackPrice2);
					if(pricCalcFoundbingeplusPric && (boxx3==bingeplus_box || boxTypeForRepush2==bingeplus_box))
					{
						
						AddPriceViewSummaryEtskOnlyBingePlus3pinFinal=parseFloat(AddPriceViewSummaryEtskOnlyBingePlus3pinFinal)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus);
						$("#contentPrice_PrimaryConn2_Etsk").html((parseFloat(res.secondPackPrice2)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus)).toFixed(2));
					}	
				//	$("#sec2Box_PrimaryConn2_Etsk").html(vcLvlPackDtls[2].boxType);
					$("#sec1Box_PrimaryConn1_Etsk").html(res.secondBoxType2);
					$("#sec2Box_PrimaryConn2_Etsk").html(res.secondBoxType3);
					$("#secondaryBox1PriceBreakTrai_Etsk").show();
					$("#secondaryBox2PriceBreakTrai_Etsk").show();
					multiTvEtskPrice=parseFloat(res.multiTVAddBoxsPrice1)+parseFloat(res.multiTVAddBoxsPrice2)+parseFloat(res.priceMultitv2)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus3pinFinal);
					$('#SecondaryPacksNames_Etsk').text((res.packToAdd)+ " * No. of connections " +(etskSecCnt)+" = Total Rs. "+(Math.ceil((parseFloat(res.multiTVAddBoxsPrice1))+(res.priceMultitv))+((parseFloat(res.multiTVAddBoxsPrice2))+(res.priceMultitv2))));
					$("#MutiTVPacks_Etsk").show();
					$("#MutiTVPacksss1_Etsk").show();
				}
				//4 pins
				if(res.NoOfConnection == 4)
				{
					// $("#TSKPrice_PrimaryConn1_Etsk").html(0/*parseFloat(res.tskValue)*/);
				//	$("#rental_PrimaryConn1_Etsk").html(vcLvlPackDtls[i].packDtls[i].productPrice);
					$("#kitPrice_PrimaryConn1_Etsk").html(res.multiTVAddBoxsPrice1);
					$("#rental_PrimaryConn1_Etsk").html(res.secondNCFPrice);
					AddPriceViewSummaryEtskOnlyBingePlus4pinFinal=0;
					if(pricCalcFoundbingeplusPric  && (boxx2==bingeplus_box || boxTypeForRepush1==bingeplus_box))
					{
						
						AddPriceViewSummaryEtskOnlyBingePlus4pinFinal=parseFloat(AddPriceViewSummaryEtskOnlyBingePlus4pinFinal)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus);
						$("#contentPrice_PrimaryConn1_Etsk").html((parseFloat(res.secondPackPrice)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus)).toFixed(2));
					}
					else
					{
						$("#contentPrice_PrimaryConn1_Etsk").html(res.secondPackPrice);
						AddPriceViewSummaryEtskOnlyBingePlus4pinFinal=0;
					}
					
				//	$("#contentPrice_PrimaryConn1_Etsk").html(AddPriceViewSummaryEtskBrkUp);
				//	$("#sec1Box_PrimaryConn1_Etsk").html(vcLvlPackDtls[1].boxType);

					// $("#TSKPrice_PrimaryConn2_Etsk").html(0/*parseFloat(res.tskValue)*/);
				//	$("#rental_PrimaryConn2_Etsk").html(vcLvlPackDtls[i].packDtls[i].productPrice);
					$("#rental_PrimaryConn2_Etsk").html(res.secondNCFPrice2);
					$("#kitPrice_PrimaryConn2_Etsk").html(res.multiTVAddBoxsPrice2);
				//	$("#contentPrice_PrimaryConn2_Etsk").html(AddPriceViewSummaryEtskBrkUp);
					$("#contentPrice_PrimaryConn2_Etsk").html(res.secondPackPrice2);
					if(pricCalcFoundbingeplusPric && (boxx3==bingeplus_box || boxTypeForRepush2==bingeplus_box))
					{
						
						AddPriceViewSummaryEtskOnlyBingePlus4pinFinal=parseFloat(AddPriceViewSummaryEtskOnlyBingePlus4pinFinal)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus);
						$("#contentPrice_PrimaryConn2_Etsk").html((parseFloat(res.secondPackPrice2)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus)).toFixed(2));
					}
				//	$("#sec2Box_PrimaryConn2_Etsk").html(vcLvlPackDtls[2].boxType);

					// $("#TSKPrice_PrimaryConn3_Etsk").html(0/*parseFloat(res.tskValue)*/);
				//	$("#rental_PrimaryConn3_Etsk").html(vcLvlPackDtls[i].packDtls[i].productPrice);
					$("#rental_PrimaryConn3_Etsk").html(res.secondNCFPrice3);
					$("#kitPrice_PrimaryConn3_Etsk").html(res.multiTVAddBoxsPrice3);
				//	$("#contentPrice_PrimaryConn3_Etsk").html(AddPriceViewSummaryEtskBrkUp);
					$("#contentPrice_PrimaryConn3_Etsk").html(res.secondPackPrice3);
					if(pricCalcFoundbingeplusPric && (boxx4==bingeplus_box || boxTypeForRepush3==bingeplus_box))
					{
						
						AddPriceViewSummaryEtskOnlyBingePlus4pinFinal=parseFloat(AddPriceViewSummaryEtskOnlyBingePlus4pinFinal)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus);
						$("#contentPrice_PrimaryConn3_Etsk").html((parseFloat(res.secondPackPrice3)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus)).toFixed(2));
					}
				//	$("#sec3Box_PrimaryConn3_Etsk").html(vcLvlPackDtls[3].boxType);
					
					$("#sec1Box_PrimaryConn1_Etsk").html(res.secondBoxType2);
					$("#sec2Box_PrimaryConn2_Etsk").html(res.secondBoxType3);
					$("#sec3Box_PrimaryConn3_Etsk").html(res.secondBoxType4);
					$("#secondaryBox1PriceBreakTrai_Etsk").show();
					$("#secondaryBox2PriceBreakTrai_Etsk").show();
					$("#secondaryBox3PriceBreakTrai_Etsk").show();
					multiTvEtskPrice=parseFloat(res.multiTVAddBoxsPrice1)+parseFloat(res.multiTVAddBoxsPrice2)+parseFloat(res.multiTVAddBoxsPrice3)+parseFloat(res.priceMultitv3)+parseFloat(AddPriceViewSummaryEtskOnlyBingePlus4pinFinal);
					$('#SecondaryPacksNames_Etsk').text((res.packToAdd)+ " * No. of connections " +(etskSecCnt)+" = Total Rs. "+(Math.ceil((parseFloat(res.multiTVAddBoxsPrice1))+(res.priceMultitv))+((parseFloat(res.multiTVAddBoxsPrice2))+(res.priceMultitv2))+((parseFloat(res.multiTVAddBoxsPrice3))+(res.priceMultitv3))));
					$("#MutiTVPacks_Etsk").show();
					$("#MutiTVPacksss1_Etsk").show();
				}
				/*etsk multi tv CR ends*/
				 tempNCFValue=parseFloat(vcLvlPackDtls[i].packDtls[i].productPrice);	
					 
					//Added by Tousif for cess cr

				//ETSK reg under partnerQuote start
				if(quotationModPincode_etsk && glbChkForAddPriceVar_etsk){
					var finalrecharge=$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(Math.ceil(parseFloat(finalAmountTrai)+parseFloat(tempNCFValue)+parseFloat(res.tskValue)+multiTvEtskPrice+parseFloat(globalAddPrice_PQ_etsk)));
					quotationModPincode_etsk=false;
					glbChkForAddPriceVar_etsk=false;
				}else{
	var finalrecharge=$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(Math.ceil(parseFloat(finalAmountTrai)+parseFloat(tempNCFValue)+parseFloat(res.tskValue)+multiTvEtskPrice));
				}

				//var finalrecharge=$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(Math.ceil(parseFloat(finalAmountTrai)+parseFloat(tempNCFValue)+parseFloat(res.tskValue)+multiTvEtskPrice));

				//ETSK reg under partnerQuote end
	finalrecharge=finalrecharge.toString();

	if(cess_State_etsk=="Y")
  {

 // var totalRecharge =(parseFloat(finalAmountTrai)+parseFloat(tempNCFValue)+parseFloat(secondarybasePackAmountTrai1)+parseFloat(secondarybasePackAmountTrai2)+parseFloat(secondarybasePackAmountTrai3));
 var totalRecharge =(parseFloat(finalAmountTrai)+parseFloat(tempNCFValue)+parseFloat(secondarybasePackAmountTrai1)+parseFloat(secondarybasePackAmountTrai2)+parseFloat(secondarybasePackAmountTrai3)+parseFloat(res.tskValue));
 var finalrecharge_cess_etsk = parseFloat(totalRecharge)*parseFloat(cess_Percent_etsk);
  var finalrechargeWithCess = "";
  finalrechargeWithCess  = parseFloat(totalRecharge)+parseFloat(finalrecharge_cess_etsk);
  var finalrecharge=$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(Math.ceil(parseFloat(finalrechargeWithCess)));
  finalrecharge=finalrecharge.toString();
  $("#TStextid_primary_kerala_cess_etsk").show();
  document.getElementById("TStextid_primary_kerala_cess_etsk").innerHTML = cessTextPrimary_etsk;
  
  }
else
{
	$("#TStextid_primary_kerala_cess_etsk").hide();
}

finalrecharge=finalrecharge.toString();
  //$("#TStextid_primary_kerala_cess").hide();
//end		

								
							
				 packPlusRentalPrice=  Math.ceil(screenThreeSelf1etsk.recharge);
				 
				 packPlusRentalPrice=packPlusRentalPrice.toString();

				 $(".ui-li-count").css("display","none");
					
					 }
					 
					 else if(res.eaiIssueFlag==="Y"){
						 $("#addOnPacks_trai").show();
						 $("#secletedPackagesid_etsk").show();
						 $("#secletedPackagesid1_etsk").show();
						 subscriberId=res.subscriberId;
						 $("#TSAccSetUpPackSel_RentalPrice_etsk").html(selectedLang['networkfeesrupees']+res.productPrice);
						//old
						//  var finalrecharge=$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(Math.ceil(finalAmountTrai)+parseInt(res.productPrice)+parseInt(secondarybasePackAmountTrai1)+parseInt(secondarybasePackAmountTrai2)+parseInt(secondarybasePackAmountTrai3));
						
						//ETSK reg under partnerQuote start
						if(quotationModPincode_etsk && glbChkForAddPriceVar_etsk){
							var finalrecharge=$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(Math.ceil(finalAmountTrai)+parseInt(res.productPrice)+parseFloat(res.tskValue)+parseFloat(globalAddPrice_PQ_etsk));
							quotationModPincode_etsk=false;
							glbChkForAddPriceVar_etsk=false;
						}else{
						 var finalrecharge=$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(Math.ceil(finalAmountTrai)+parseInt(res.productPrice)+parseFloat(res.tskValue));
						}	
						//var finalrecharge=$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(Math.ceil(finalAmountTrai)+parseInt(res.productPrice)+parseFloat(res.tskValue));
						//ETSK reg under partnerQuote ends
						 finalrecharge=finalrecharge.toString();
						
						 packPlusRentalPrice= Math.ceil(screenThreeSelf1etsk.recharge);	
						 packPlusRentalPrice=packPlusRentalPrice.toString();
						 $(".ui-li-count").css("display","none");
								 }
					//added by akhil
					eTSKRecommendedRechargeAmount=$("#TSAccSetUpPackSel_RechargeAmount_etsk").val();

					flexiPlan2=0;
		
					if(res.flexiPackPrice){
						
						$("#flexiRechargeetsk").show();

						if(!res.flexiDealerIncentiveAnnual)
							$('#flexiAnnualDiv').hide();
						else {
							$('#flexiAnnualDiv').show();
							$("#flexiPlanAnnualetsk").find('.ui-btn-inner').find('.ui-btn-text').text(selectedLang['flexiPlanAnnual']+": - Rs."+res.flexiPackPriceAnn);
							$("#flexiMarginAnnualetsk").text(selectedLang['dealermargin'] + " - " +res.flexiDealerIncentiveAnnual);
							$("#flexiBonusAnnualetsk").text(selectedLang['customerBonus'] + " - Rs." +res.flexiPackPrice);
							$("#flexirecetsk").val(res.flexiPackPriceAnn+parseInt(eTSKRecommendedRechargeAmount-res.flexiPackPrice));
						}
						if(!res.flexiDealerIncentiveSemiAnnual)
							$('#flexiSemiAnnualDiv').hide();
						else {
							$('#flexiSemiAnnualDiv').show();
							$("#flexiPlanSemiAnnualetsk").find('.ui-btn-inner').find('.ui-btn-text').text(selectedLang['flexiPlanSemiAnnual']+": - Rs."+res.flexiPackPriceSemi);
							$("#flexiMarginSemiAnnualetsk").text(selectedLang['dealermargin'] + " - " +res.flexiDealerIncentiveSemiAnnual);
							$("#flexiBonusSemiAnnualetsk").text(selectedLang['customerBonus'] + " - Rs." +res.flexiPackPriceSemiBonus);
							$("#flexirecetsk1").val(res.flexiPackPriceSemi+parseInt(eTSKRecommendedRechargeAmount-res.flexiPackPrice));
						}

						if(!res.flexiDealerIncentiveAnnual && !res.flexiDealerIncentiveSemiAnnual) {
							$("#flexiRechargeetsk").hide();
						} else {
							$("#flexiPlanMonthlyetsk").find('.ui-btn-inner').find('.ui-btn-text').text("Recommended Monthly Recharge"+": - Rs."+res.flexiPackPrice);
							$("#flexiMarginMonthlyetsk").text(selectedLang['dealermargin'] + " - " +"NA");
							$("#flexiBonusMonthlyetsk").text(selectedLang['customerBonus'] + " - Rs." +"0");
							$("#flexirecetsk2").val(eTSKRecommendedRechargeAmount);

							$('#rechargeOffersLabeletsk').addClass("active");
							$('#rechargeOffersLabeletsk').parent().find(".accordion-data").css("display","block");

							$('#flexirecetsk,#flexirecetsk1').prop("checked",false).checkboxradio("refresh");
							$('#flexirecetsk2').prop("checked",true).checkboxradio("refresh");
						}

					}else{
						$("#flexiRechargeetsk").hide();
					}

					/*etsk multi tv CR starts*/
					$("#totPayablePrice_PrimaryConn_Etsk").html(eTSKRecommendedRechargeAmount);
					/*etsk multi tv CR ends*/

					/*Code for etsk view final summary code starts */
					if(res.DhamakaETSK=='Dhamaka')
					{
						$("#kitPrice_PrimaryConn_Etsk").html("0");
						$("#kitPrice_PrimaryConn1_Etsk").html("0");
						$("#kitPrice_PrimaryConn2_Etsk").html("0");
						$("#kitPrice_PrimaryConn3_Etsk").html("0");
						//bracket code
						$("#totPayablePrice_PrimaryConn_Etsk").html(res.DhamakaReqRechAmtETSK+"*("+res.offerTypeFromBE+")");
						$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(res.DhamakaReqRechAmtETSK);
						//auto populate req rech amount
						//$("#rental_PrimaryConn_Etsk").html("0");
						//$("#contentPrice_PrimaryConn_Etsk").html("0");
					}
					/*Code for etsk view final summary code ends */

				};
				accountSetupEtskFunc.prototype.getRentalPackFailure = function(res){
					
					showAlert("error",res.errorMessage);
				};
			
				
				
				////////
				
				screenThree1etsk.prototype.validateFields = function()
				{

					$("#TSAccSetUpLanding_etskPopupOk .ui-btn-text").text(selectedLang['OK']);
					$("#TSAccSetUpLanding_etskPopupCancel .ui-btn-text").text(selectedLang['cancel']);
					screenThreeSelf1etsk.subId = $("#TSAccSetUpPackSel_SubID_etsk").text();
					screenThreeSelf1etsk.offerName = $("#TSAccSetUpPackSel_OfferName_etsk").val();
					screenThreeSelf1etsk.packageName =$("#TSAccSetUpPackSel_PackName_etsk option:selected").text();  //taking text
					screenThreeSelf1etsk.packageOne = $("#TSAccSetUpPackSel_Pack1_etsk").val();
					
					/*regionalPackageSiebelNameArray=[];
					$('select#TSAccSetUpPackSel_Pack1').find('option:selected').each(function () {
						regionalPackageSiebelNameArray.push($(this).val());   	
					});*/
					//addOnPackageData=[];
				
					screenThreeSelf1etsk.slotSelected = $('#Tsavailableslots_etsk').val();
					preferedDate  = $("#slotDateId_etsk").val();
					
					
					if(ocsFlag==="Y"){

						preferedDate  = $("#slotDateId_etsk").val();

					}
					else{
					 preferedDate = "null";
					}

				$('#TataskyDropdwnDiv_etsk input:checked').each(function() {
						
					tataskyPacksSelectedDetails.push(this.name);
					});
				$('#TataskyDropdwnDiv_etsk input:not(:checked)').each(function() {
					
					var index = tataskyPacksSelectedDetails.indexOf(this.name);    // <-- Not supported in <IE9
					if (index !== -1) {
						tataskyPacksSelectedDetails.splice(index, 1);
					}
					});

				$('#BroadcastDropdwnDiv_etsk input:checked').each(function() {
					
					broadcastPacksSelectedDetails.push(this.name);
					});
				$('#BroadcastDropdwnDiv_etsk input:not(:checked)').each(function() {
					
					var index = broadcastPacksSelectedDetails.indexOf(this.name);    // <-- Not supported in <IE9
					if (index !== -1) {
						broadcastPacksSelectedDetails.splice(index, 1);
					}
					});
				

				$('#AlacarteDropdwnDiv_etsk input:checked').each(function() {
					alacartePacksSelectedDetails.push(this.name);
					});
				$('#AlacarteDropdwnDiv_etsk input:not(:checked)').each(function() {
					
					var index = alacartePacksSelectedDetails.indexOf(this.name);    // <-- Not supported in <IE9
					if (index !== -1) {
						alacartePacksSelectedDetails.splice(index, 1);
					}
					});

				$('#PopularDropdwnDiv_etsk input:checked').each(function() {
					
					popularPacksSelectedDetails.push(this.name);
					});
				$('#PopularDropdwnDiv_etsk input:not(:checked)').each(function() {
					
					var index = popularPacksSelectedDetails.indexOf(this.name);    // <-- Not supported in <IE9
					if (index !== -1) {
						popularPacksSelectedDetails.splice(index, 1);
					}
					});


					
					if(!validationObj.isMandatory(screenThreeSelf1etsk.offerName)){
						showAlert("alert",Messages.emptyOffername);
						return false;
					}
					if(!($("#TSAccSetUpPackSel_Uom_etsk").val())  || ($("#TSAccSetUpPackSel_Uom_etsk").val() =="Select FTA Package Duration")){
						showAlert("alert",Messages.emptyUom);
						return false;
					}
		
					if(!validationObj.isMandatory(screenThreeSelf1etsk.packageName) || (screenThreeSelf1etsk.packageName=="Select DD FTA Pack")){
						showAlert("alert",Messages.emptyPackageName);
						return false;
					}	
					
					if(screenThreeSelf1etsk.recharge==0){
						screenThreeSelf1etsk.recharge="";
					}
					return true;
			
				};

				
				$(document).on("keypress","#TSAccSetUpLanding_Pincode_etsk",function(e){
					e.stopImmediatePropagation();
					var val = $(this).val();
					if(validationObj.isMaxLenght(e, this.id, configObj.maxLenght.pincode))
					{
						validationObj.isNumber(e, val);
					}
				});

				$(document).on("keypress","#TSAccSetUpDetails_FName_etsk",function(e){
					e.stopImmediatePropagation();
					validationObj.isMaxLenght(e, this.id, configObj.maxLenght.Fname);
				});

				$(document).on("keypress","#TSAccSetUpDetails_LName_etsk",function(e){
					e.stopImmediatePropagation();
					validationObj.isMaxLenght(e, this.id, configObj.maxLenght.Lname);
				});

				$(document).on("keypress","#TSAccSetUpDetails_Mobile_etsk", function(e){
					e.stopImmediatePropagation();
					var val = $(this).val();
					if(validationObj.firstZero(e, val))
					{
						if(validationObj.isMaxLenght(e, this.id, configObj.maxLenght.mobile))
						{
							validationObj.isNumber(e, val);
						}
					}	
				});
				//added by karthi
				$(document).on("keypress","#TSAccSetUpDetails_SecondaryMobile_etsk", function(e){
					e.stopImmediatePropagation();
					var val = $(this).val();
					if(validationObj.firstZero(e, val))
					{
						if(validationObj.isMaxLenght(e, this.id, configObj.maxLenght.mobile))
						{
							validationObj.isNumber(e, val);
						}
					}	
				});
				//end

				$(document).on("keypress","#TSAccSetUpDetails_Address1_etsk, #TSAccSetUpDetails_Address2_etsk, #TSAccSetUpDetails_Building_etsk",function(e){
					e.stopImmediatePropagation();
					validationObj.isMaxLenght(e, this.id, configObj.maxLenght.address);
				});

				$(document).on("keypress","#TSAccSetUpDetails_Landmark_etsk",function(e){
					e.stopImmediatePropagation();
					validationObj.isMaxLenght(e, this.id, configObj.maxLenght.landmark);
				});

				$(document).on("keypress","#TSAccSetUpPackSel_RechargeAmount_etsk",function(e){
					e.stopImmediatePropagation();
					var val = $(this).val();
					if(validationObj.isMaxLenght(e, this.id, configObj.maxLenght.rechAmt))
					{
						validationObj.isNumber(e, val);
					}
				});
				
				
				
	//////////////////////////
				
				$("#TSAccSetUpPackSel_Save_etsk").on("click",function(e){
					   
					 
					   
					   /*if(ocsFlag==="Y"){
							preferedDate = $("#slotDateId_etsk").val();
							
							var now = new Date();
							var d1 = disableDate(now);
							
							if (preferedDate < d1) {
								showAlert("alert", Messages.Dateerror);
								return;
							} 
							else if(preferedDate > maxDatePrimary) {
								
								showAlert("alert", Messages.Dateerror2);
								return;
							}
							else if(!validationObj.isMandatory(preferedDate)){
								
								showAlert("alert",Messages.emptyprefereddate);
								return false;
								
							}
							}*/
					  
					
					   var dealerFixedRechargeApplied = applyETSKFixedDealerRechargeBeforeSave();
					   var finalrecharge=$("#TSAccSetUpPackSel_RechargeAmount_etsk").val();
					   finalrecharge=finalrecharge.toString();

					   /*Code for etsk view final summary code starts */
						if($("#TSAccSetUpPackSel_RechargeAmount_etsk").val() == "")
						{
							showAlert('alert',Messages.validRechargeAmt);
							return;
						}
					   /*Code for etsk view final summary code ends */

							//added by akhil

						if(!dealerFixedRechargeApplied && parseFloat(finalrecharge)<parseFloat(eTSKMinRechargeAmount))
						{
							showAlert("message", Messages.eTSKminRecharge + eTSKMinRechargeAmount);
							$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(eTSKMinRechargeAmount);
							return;
						}
						else
						{
							//finalrecharge="200";
						}

						//end
					  
					 /* Save later/updated data only in the separate UpdatedData tag. */
					 saveUpdatedBookingDetailsToFirebaseETSK(finalrecharge);
					
					 packPlusRentalPrice= Math.ceil(screenThreeSelf1etsk.recharge);
					 packPlusRentalPrice=packPlusRentalPrice.toString();
					
					 
						var tempSelectedPacksArray=selectedAllPacks;
						var finalValidatedPacksArray=[];
					
						//new
						var objectForm={};
						//pricePointPackage=$("#TSAccSetUpPackSel_PackName_etsk").val();
						//end
						
						 var tempSelectedPack=[];
						 var validationPack="";
						
						for(var i=0;i<tempSelectedPacksArray.length;i++){
							if(i==0){
								//old
								//finalValidatedPacksArray.push(tempSelectedPacksArray[i]);
								objectForm.Packs=tempSelectedPacksArray[i];
								objectForm.Price=pricePointPackage;
								finalValidatedPacksArray.push(objectForm);
								objectForm={};
								
							}else{
								
								/*tempSelectedPack=selectedAllPacks[i].split("-");
								validationPack=tempSelectedPack[0].substring(0, tempSelectedPack[0].length-1);
								finalValidatedPacksArray.push(validationPack);*/
								
								//added new
								tempSelectedPack=selectedAllPacks[i].split("~");
								
								//added new
								var priceSeparated=tempSelectedPack[0].split('Rs. ')[1];
								
								//end
								var test=tempSelectedPack[0].replace(/(.*?) Rs.*/i, "$1");
								
								validationPack=test.substring(0, test.length-2);
								//validationPack=tempSelectedPack[0].substring(0, tempSelectedPack[0].length-1);
								
							  //addd new
								objectForm.Packs=validationPack;
								objectForm.Price=priceSeparated;
								finalValidatedPacksArray.push(objectForm);

								objectForm={};
								//end
								
								//old
								//finalValidatedPacksArray.push(validationPack);
								//end
							}
							
							//tempArray.push((selectedAllPacks[i].split("-")).substring(0,selectedAllPacks[i].split("-").length-1));
						}
						
				
			
						
								
						
						/*for(var b=0;b<finalValidatedPacksArray.length;b++){
							if(finalValidatedPacksArray[b].includes("Binge")){
								
								bingeSelected='Y';
								finalValidatedPacksArray.splice(b,1);
								break;
							}else{
								
								bingeSelected='N';
							}
						}*/
						//binge code end
					/*alert("bookingFormNumber"+bookingFormNumber);
					alert("subscriberID"+subscriberID);
					alert("finalrecharge"+finalrecharge);
					alert("finalValidatedPacksArray"+JSON.stringify(finalValidatedPacksArray));
					alert("bingeSelected"+bingeSelected);*/
				//doRechargeETSKPickPackConfirmSlotWOrkOrder(bookingFormNumber,subID,rechargeAmount,UserName,selectedPacksArray,bingeSelected) 	
				//var parameters = [bookingFormNumber,subscriberID,finalrecharge,getETSKLoginUserName(),finalValidatedPacksArray,bingeSelected];
				
				// preferedDate = $("#slotDateId_etsk").val();
				// var slotSelection=$('#Tsavailableslots_etsk').val();
				// if(!validationObj.isMandatory(slotSelection)){
				// showAlert("alert",Messages.emptyslot);
				// return false;
			
				// }
		//mgm evd PIN incorporation while sending recharge amount
		 //mgm Code for reading pin and validation
		 //code to validate EVD PIN mgm
		 if(loginObj.enableEvdPin){
			if($('#TSAccSetUpPackSel_RechargeAmount_etsk_pin').val()=='' || $('#TSAccSetUpPackSel_RechargeAmount_etsk_pin').val()==' ' || (!$('#TSAccSetUpPackSel_RechargeAmount_etsk_pin').val())){
				showAlert('alert',Messages.emptyEvdPin);
				return;  
				  }else if($('#TSAccSetUpPackSel_RechargeAmount_etsk_pin').val().length>10)
				  {
				  showAlert('alert',Messages.validEvdPin);
				  return;  
				  }
		}
	
		 //EVD PIN end mgm
	
	   //end
		//mgmend
		//by shiva
		if(ocsFlag=="Y"){
			preferedDate = $("#slotDateId_etsk").val();
			var slotSelection=$('#Tsavailableslots_etsk').val();
			if(!validationObj.isMandatory(slotSelection)){
			showAlert("alert",Messages.emptyslot);
			return false;
		  }
		 }
		//end
				
				var parameters=[];
				if(ocsFlag=="Y"){
					//CR# 29066
					/*etsk multi tv starts*/
					/* CR-54377 bingeplus code starts */
					parameters = [bookingFormNumber,subscriberID,finalrecharge,getETSKLoginUserName(),finalValidatedPacksArray,bingeSelected,slotSelection,taskId,preferedDate,"Y",eTSKRecommendedRechargeAmount,offers_etsk_selected,$('#TSAccSetUpPackSel_RechargeAmount_etsk_pin').val(),loginObj.userID,finalMultiTVPacksArray,flexiPlan2,selectedAllPacksCategoryETSK];//mgm
					/* CR-54377 bingeplus code ends */
					/*etsk multi tv ends*/
				//	parameters = [bookingFormNumber,subscriberID,finalrecharge,getETSKLoginUserName(),finalValidatedPacksArray,bingeSelected,slotSelection,taskId,preferedDate,"Y",eTSKRecommendedRechargeAmount];
				}
				else{
					//CR# 29066
					/*etsk multi tv starts*/
					/* CR-54377 bingeplus code starts */
					parameters = [bookingFormNumber,subscriberID,finalrecharge,getETSKLoginUserName(),finalValidatedPacksArray,bingeSelected,"","","","N",eTSKRecommendedRechargeAmount,offers_etsk_selected,$('#TSAccSetUpPackSel_RechargeAmount_etsk_pin').val(),loginObj.userID,finalMultiTVPacksArray,flexiPlan2,selectedAllPacksCategoryETSK];//mgm2
					/* CR-54377 bingeplus code ends */
					/*etsk multi tv ends*/
					// parameters = [bookingFormNumber,subscriberID,finalrecharge,getETSKLoginUserName(),finalValidatedPacksArray,bingeSelected,"","","","N",eTSKRecommendedRechargeAmount];
				}
					messageRecharge = "An amount of Rs. "+finalrecharge+" will be deducted from your EVD account.";
					if(screenThreeSelf1etsk.recharge=="") {
						//accountSetupSelf1.pickPackAndWorkOrderCreationPrimary(configObj.adapter.EAIAdapter, configObj.procedure.pickPackAndWorkOrderCreationPrimary, parameters);
						accountSetupEtskObj.RechargeETSKPickPackConfirmSlotWOrkOrder(configObj.adapter.HttpETSKAdapter, configObj.procedure.doRechargeETSKPickPackConfirmSlotWOrkOrder, parameters);
					}
					else {
						
						$("#TSAccSetUpLanding_etskPopupOk .ui-btn-text").text(selectedLang['confirmLabel']);
						$("#TSAccSetUpLanding_etskPopupCancel .ui-btn-text").text(selectedLang['Modifylabel']);
						$(".popupBtnLinkDiv .ui-btn-inner").css("padding", "7px 1px");//mgm
						if(userOS=="Windows"||userOS=="iOS"){
							$(".popupBtnLinkDiv #TSAccSetUpLanding_etskPopupOk .ui-btn-inner").css("padding", "7px 0px");
						}
						popUpCancelFlag = true;
						showAlert("confirm",messageRecharge,function(e){
							e.stopImmediatePropagation();
							$("#TSAccSetUpLanding_etskPopup").popup();
							$('#TSAccSetUpLanding_etskPopup').popup('close');
							$("#TSAccSetUpLanding_etskPopupOk .ui-btn-text").text(selectedLang['OK']);
							$("#TSAccSetUpLanding_etskPopupCancel .ui-btn-text").text(selectedLang['cancel']);
							$(".popupBtnLinkDiv .ui-btn-inner").css("padding", "7px 14px");
							//console.log("nonocs");
							//accountSetupSelf1.pickPackAndWorkOrderCreationPrimary(configObj.adapter.EAIAdapter, configObj.procedure.pickPackAndWorkOrderCreationPrimary, parameters);
							accountSetupEtskObj.RechargeETSKPickPackConfirmSlotWOrkOrder(configObj.adapter.HttpETSKAdapter, configObj.procedure.doRechargeETSKPickPackConfirmSlotWOrkOrder, parameters);
						});
					}
					
						
				   });
				
				accountSetupEtskFunc.prototype.RechargeETSKPickPackConfirmSlotWOrkOrder = function(adapterName, procedureName, parameters){
					serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.doRechargeETSKPickPackConfirmSlotWOrkOrderservice);
				};
				accountSetupEtskFunc.prototype.RechargeETSKPickPackConfirmSlotWOrkOrderSuccess = function(res){
					try
					{

						addOnPackageData=[];
						var asclabel = '';
        				var poptype = "message";
						setTimeout(function(){
							if(userNameAuth ==loginObj.hideASC){
							$("#TSAccSetUpLanding_etskPopupOk .ui-btn-text").text(selectedLang['Yes']);
							$("#TSAccSetUpLanding_etskPopupCancel .ui-btn-text").text(selectedLang['No']);
							asclabel = "\n\n" +"Do you want to get ASC Warranty";
							poptype = "confirm";
							}
							else{
								$("#TSAccSetUpLanding_etskPopupOk .ui-btn-text").text(selectedLang['OK']);
								$("#TSAccSetUpLanding_etskPopupCancel .ui-btn-text").text(selectedLang['cancel']);
							}
							showAlert(poptype, res.message + asclabel,function(e){
								e.stopImmediatePropagation();
								if(userNameAuth == loginObj.hideASC){
									setTimeout(function(){
										CommonFunctions.changePage("#TSWarrenty");
										$("#TSwarrentysubID").val(subscriberID);
										$(".multipleRmnLebelWarranty").hide();
										$("#warrantySubmit").hide();
										$("#warrantyCancel").hide();
										$("#multipleSubidListRadioWarranty").hide();
										$("#multipleSubidListRadioWarranty").empty();
									//	TSWarrentyObj.ASCwarrentymonthconfig();
									},300);
									return;
									}
									else{
								$("#TSAccSetUpLanding_etskPopup").popup();
								$('#TSAccSetUpLanding_etskPopup').popup('close');
									}
								/*$("#accSetupInputPage,.homeBtnDiv").show();*/
								$(".homeBtnDiv").show();
							/*Code added by suresh for reseting the pincode dropdown starts*/	
	$("#TSAccSetUpDetails_Town_etsk").empty();
	$("#TSAccSetUpDetails_Town_etsk").prepend("<option value='' selected >"+selectedLang['selectTowncode_locality']+"</option>");                                                              
	$("#TSAccSetUpDetails_Town_etsk").selectmenu("refresh");

	$("#TSAccSetUpDetails_languageSelect_etsk").empty();
	$("#TSAccSetUpDetails_languageSelect_etsk").prepend("<option value='' selected >"+selectedLang['priLang']+"</option>");                                                   
	$("#TSAccSetUpDetails_languageSelect_etsk").selectmenu("refresh");

	$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").empty();
	$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").prepend("<option value='' selected >"+selectedLang['secLang']+"</option>");                                                   
	$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").selectmenu("refresh");

	$("#TSAccSetUpDetails_Box_etsk").empty();
	$("#TSAccSetUpDetails_Box_etsk").prepend("<option value='' selected >"+selectedLang['SelectBoxType']+"</option>");                                                       
	$("#TSAccSetUpDetails_Box_etsk").selectmenu("refresh");
	/**Code added by Suresh for etsk header change and select offer type default value autopopulate */
	$("#TSAccSetUpDetails_offers_etsk option:first").attr("selected", "selected");
	$("#TSAccSetUpDetails_offers_etsk option[value='']").prop("selected", true);
	$("#TSAccSetUpDetails_offers_etsk").selectmenu("refresh");
	$('.headerText').text(selectedLang['etskReg']);
	/**Code added by Suresh ends*/
/**code ends */		
							if(repushETSK!="Repush") {
								$("#TSAccSetUpPackSel_etsk").hide();
								$("#TSAccSetUpDetails_etsk").show();
							} else {
								//CommonFunctions.changePage("#TSLanding");
								pageIdIbtnChk="etskRepushPg";
								$('.headerText').text(selectedLang['etskRepush']);
								//	$('#TSAccSetUpLanding_etskRepush').show();
								$('#TSAccSetUpPackSel_etskRepush').hide();
								$('#etskRepushLandingPage').show();
								setTimeout(function() {
									CommonFunctions.changePage("#TSAccSetUpLanding_etskRepush");
								}, 300);
							}

								CommonFunctions.resetFields();
							});

							if(res.transId) {
								$('#TSAccSetUpLanding_etskPopupOkkk').prop('title',res.transId);
								$('#TSAccSetUpLanding_etskPopupOkkk').show();
							}
						},50);	
					}
					catch (ex) 
					{
						
						showAlert("error", Messages.catchError);
						return;
					}
				};
			$(document).on('click','#TSAccSetUpLanding_etskPopupCancel', function(){

/*following code for ASC warranty*/										
			//	CommonFunctions.changePage("#etskRepushLandingPage");
			if($('.headerText').html()=="eTSK Registration")
			{
				pageIdIbtnChk="etskReg";
				$('.headerText').text(selectedLang['etskReg']);
				page_id = "#TSAccSetUpLanding_etsk";
				
				$("#TSAccSetUpDetails_Town_etsk").empty();
				$("#TSAccSetUpDetails_Town_etsk").prepend("<option value='' selected >"+selectedLang['selectTowncode_locality']+"</option>");
				if (visitedEtskPg == "2") {
					$("#TSAccSetUpDetails_Town_etsk").selectmenu("refresh");
				}

				$('#TSAccSetUpDetails_offers_etsk').empty();
				$('#TSAccSetUpDetails_offers_etsk').prepend("<option value='' selected >"+selectedLang['electoffertype']+"</option>");

				$("#TSAccSetUpDetails_languageSelect_etsk").empty();
				$("#TSAccSetUpDetails_languageSelect_etsk").prepend("<option value='' selected >"+selectedLang['priLang']+"</option>");

				//		$("#TSAccSetUpDetails_languageSelect_etsk option[value='']").prop("selected", true);
				if (visitedEtskPg == "2") {
					$("#TSAccSetUpDetails_languageSelect_etsk").selectmenu("refresh");
				}



				$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").empty();
				$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").prepend("<option value='' selected >"+selectedLang['secLang']+"</option>");

				//	$("#TSAccSetUpDetails_SecondlanguageSelect_etsk option[value='']").prop("selected", true);
				if (visitedEtskPg == "2") {
					$("#TSAccSetUpDetails_SecondlanguageSelect_etsk").selectmenu("refresh");
				}



				$("#TSAccSetUpDetails_Box_etsk").empty();
				$("#TSAccSetUpDetails_Box_etsk").prepend("<option value='' selected >"+selectedLang['SelectBoxType']+"</option>");

				//	$("#TSAccSetUpDetails_Box_etsk option[value='']").prop("selected", true);
				if (visitedEtskPg == "2") {
					$("#TSAccSetUpDetails_Box_etsk").selectmenu("refresh");
				}
				DemoAcc = '5'
				
				if($("#TSAccSetUpLanding_etskPopupCancel span span").html() == 'No')
				{
					$('#TSAccSetUpDetails_etsk').show();
					$('#TSAccSetUpPackSel_etsk').hide();
				}
			}
			else if($('.headerText').html()=="eTSK Repush")
			{
				pageIdIbtnChk="etskRepushPg";			
				$('.headerText').text(selectedLang['etskRepush']);
				if($("#TSAccSetUpLanding_etskPopupCancel span span").html() == 'No')
				{
					page_id = "#TSAccSetUpLanding_etskRepush";
					$('#TSAccSetUpPackSel_etsk').hide();
					$('#TSAccSetUpPackSel_etskRepush').hide();
					$('#etskRepushLandingPage').show();
					setTimeout(function() {
						CommonFunctions.changePage("#TSAccSetUpLanding_etskRepush");
					}, 300);
				}
				
				
			}

});

				accountSetupEtskFunc.prototype.RechargeETSKPickPackConfirmSlotWOrkOrderFailure = function(res){
						
					showAlert("error",res.errorMessage);
				};

				
				function myFunction(value)
				{
					//console.log("hit");
					finalValidatedPacksArray=[];
					oldDate ='1';
					preferedDate = $("#slotDateId_etsk").val();
					//console.log("Date:"+preferedDate);
					var now = new Date();
					var d1 = disableDate(now);
					//console.log("now:" + d1);
					if (preferedDate < d1) {
						showAlert("alert", Messages.Dateerror);
						return;
					} 
					else if(preferedDate > maxDatePrimary) {
						//console.log("maxDatePrima:"+maxDatePrimary);
						showAlert("alert", Messages.Dateerror2);
						return;
					}
					else if(!validationObj.isMandatory(preferedDate)){
						//console.log('validate');
						showAlert("alert",Messages.emptyprefereddate);
						return false;
						
					}

				var parameters = [bookingFormNumber,subscriberID,preferedDate];

				accountSetupEtskObj.doetskGetSlot(configObj.adapter.HttpETSKAdapter,configObj.procedure.etskGetSlot, parameters);
				
				}		
				
				accountSetupEtskFunc.prototype.doetskGetSlot = function(adapterName, procedureName, parameters){
					serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.etskGetSlot);
				};
				
				
				accountSetupEtskFunc.prototype.doetskGetSlotSuccess = function(res){
					$("div").scrollTop(2200);
					
					$('#TSAccSetUpPackSel_RechargeAmount_etsk').show();
					$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').show();
					
					try{
					var slots=" ";
					var slotselection = null;
					oldDate='0';
					newDate='1';
					var slotSuggestions=res.slotSuggestions;
					orderID = res.orderId;
					taskId = res.taskId;
					

				
					
				 for(var i = 0; i < res.slotSuggestions.length; i++)
					{
					 //console.log("Inside");
					
						 var starttime=slotSuggestions[i].start;
						 var time1= formatTimeAmPm(starttime);
						 //console.log("formatedtime:"+time1);
							var endtime = slotSuggestions[i].end;
							var time2= formatTimeAmPm(endtime);
						
						slots = slots+"<option value="+slotSuggestions[i].start+"*"+slotSuggestions[i].end+">"+time1+" - "+time2+"</option>";
									
						
						}
					 $("#TSprimaryslot_etsk").show();
					$("#TSprimaryslotsfield_etsk").show();
					
					
					 $("#Tsavailableslots_etsk").show();
					$("#Tsavailableslots_etsk").html("").append(slots);
					$("#Tsavailableslots_etsk").prepend("<option value='' selected>"+selectedLang['selecttimeslot']+"</option>");
					$("#Tsavailableslots_etsk option:first").attr("selected", "selected");
					$("#Tsavailableslots_etsk option[value='']").prop("selected", true);
					$("#Tsavailableslots_etsk").selectmenu("refresh");
					
					
					}
					
					catch (ex) 
					{ 
						showAlert("error", Messages.catchError);
						return; 
					}
					
						
				};


				accountSetupEtskFunc.prototype.doetskGetSlotFailure = function(res){
						
					showAlert("error",res.errorMessage);
				};


				//by shiva
				$("#etskRepushSubmit").on("click",function(e){
					//accountSetupEtskObj=new accountSetupEtskFunc();

							
							var repsuhBookingFormNo=$("#etskRepushBookingFormNo").val();
						/*	if(pincode != null && pincode !="" && pincode != undefined)
							{
								if(pincode.length !== 6)
								{
									//showAlert("alert",Messages.validPincode);
									alert("Please enter the valid pincode");
								}
								else{*/
									//var source="MOBWEB";
									///var userName =getETSKLoginUserName();
						//the following code added by suresh for alphanumeric check for android and ios device
									if(/^[a-z0-9]+$/i.test(repsuhBookingFormNo))
									{
										var parameters=[repsuhBookingFormNo,getETSKLoginUserName()];
									accountSetupEtskObj.getRepushStatus(configObj.adapter.HttpETSKAdapter, configObj.procedure.etskGetRepushStatus, parameters);
									}
									else
									{
										showAlert("alert",Messages.validEtskBookingNumber);
									}
						/*		}
							}
							else{
								showAlert("alert",Messages.emptyPincode);
							}*/
						});
						
						//validatePinCode(pincode,userName,source) 
						
							
			

				accountSetupEtskFunc.prototype.getRepushStatus = function(adapterName, procedureName, parameters){
					serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.etskGetRepushStatus);
				};
				
				accountSetupEtskFunc.prototype.doetskRepushStatusFailure = function(res){
						
					showAlert("error",res.errorMessage);
				};
			accountSetupEtskFunc.prototype.doetskRepushStatusSuccess = function(res){
			/* ETSK Repush status handling - aligned with TS flow.
			 * Repush continues only for Cancelled / Unscheduled / Cancellations.
			 * Booking Number remains the only Repush identifier; no TSK PIN is used.
			 */
			var etskRepushStatus = String(
				res.accountStatus ||
				res.workOrderStatus ||
				res.woStatus ||
				res.WO_STATUS ||
				res.status ||
				res.requestType ||
				""
			).trim();

			if(etskRepushStatus &&
				   etskRepushStatus !== "Cancelled" &&
				   etskRepushStatus !== "Unscheduled" &&
				   etskRepushStatus !== "Cancellations")
			{
				showAlert("alert", Messages.noUnscheduledWO);
				return false;
			}

			//	accountSetupEtskObj.AccountCreationETSKSuccess(res);
				/*code added by Suresh for repush change page if recharge not done -starts */
				//CommonFunctions.changePage("#TSAccSetUpLanding_etsk");
				/**ends */
				

				/*code added by Suresh for repush change page if recharge  done -starts */
				$("#flexiRechargeetsk,#flexiPlanInfo2").hide();

				repushETSK="Repush";
				if(res.rechargeSuccess=='Y'){
					$("#etskRepushLandingPage").hide();
					$("#TSAccSetUpPackSel_etskRepush").show();
					$("#TSAccSetUpPackSel_SubID_etskRepush").text(selectedLang['subIDRechargeLabel1']+" - "+res.subID);
					$("#TSAccSetUpPackSel_bookingFormNumber_etskRepush").text(selectedLang['etskbookingformnumber']+" - "+res.bookingFormNumber);
				
					accountSetupEtskFunc.prototype.bookingFrmNumber=res.bookingFormNumber;
					accountSetupEtskFunc.prototype.subID=res.subID;
					var selectedAllUniquePacks = [];
				
					$.each(res.selectedPacks, function(i, el){
						
						if($.inArray(el, selectedAllUniquePacks) === -1) selectedAllUniquePacks.push(el);
					});
					
					selectedAllPacks=[];
					/*bingeplus change starts suresh*/
					selectedAllPacksCategoryETSK=[];
					/*bingeplus change ends suresh*/
					
					for(var k=0;k<selectedAllUniquePacks.length;k++){
						selectedAllPacks.push(selectedAllUniquePacks[k].PACK_NAME);
						/*bingeplus change starts suresh*/
						selectedAllPacksCategoryETSK.push(selectedAllUniquePacks[k].PACK_NAME+"~"+"BasicPacks");
						/*bingeplus change ends suresh*/
					}

					

					 $('#selctedPacksDisplayPrimaryAndRepush_etskRepush').empty();

					 var temp=$('<ul data-role="listview"  >');
					 
					 
					  for(var i = 0; i < selectedAllPacks.length; i++)
					  {	
							  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
					  }

					  temp.append( '</ul>');
				   
					 $('#selctedPacksDisplayPrimaryAndRepush_etskRepush').append(temp);
					 
					  $('#selctedPacksDisplayPrimaryAndRepush_etskRepush').trigger('create');
				}else{
					$("#TSAccSetUpPackSel_etskRepush").hide();
					$("#etskRepushLandingPage").show();
					//CR 29066
					offers_etsk_selected=res.etskSelectedOffer;
					//CR# 29066 end
					accountSetupEtskObj.AccountCreationETSKSuccess(res);
					/**code added by Suresh for header change */
					$('.headerText').text(selectedLang['etskRepush']);
			/**The following code added by Suresh for filter CR */		
				/*	
					$('#checkbox-choice-others,#checkbox-choice-gujarati,#checkbox-choice-tamil,#checkbox-choice-malayalam,#checkbox-choice-punjabi,#checkbox-choice-bengali,#checkbox-choice-english,#checkbox-choice-odia,#checkbox-choice-telugu,#checkbox-choice-hindi,#checkbox-choice-kannada,#checkbox-choice-marathi,#checkbox-choice-bangla').prop('checked', false);
					$('#checkbox-choice-BengaliRegional,#checkbox-choice-EnglishEntertainment,#checkbox-choice-EnglishMovies,#checkbox-choice-Entertainment,#checkbox-choice-HindiEntertainment,#checkbox-choice-HindiMovies,#checkbox-choice-Kids,#checkbox-choice-KnowledgeAndLifestyle,#checkbox-choice-Movies,#checkbox-choice-Music,#checkbox-choice-News,#checkbox-choice-Others,#checkbox-choice-PunjabiRegional,#checkbox-choice-Spiritual,#checkbox-choice-Sports,#checkbox-choice-TataSkyServices').prop('checked', false);
					$('#checkbox-choice-Hd,#checkbox-choice-StandardDefinition').prop('checked', false);
					$("#PopularDropdwnDiv_etsk").empty();
					$('#popularPacks_etsk').hide();
					$("#TSAccSetUpPackSel_PackDetail_Popular_etsk_UOM").hide();
					
					$("#TataskyDropdwnDiv_etsk").empty();
					$('#tataskyPacks_etsk').hide();
					$("#TSAccSetUpPackSel_PackDetail_Tatasky_etsk_UOM").hide();
					
					$("#BroadcastDropdwnDiv_etsk").empty();
					$('#broadcastPacks_etsk').hide();
					$("#TSAccSetUpPackSel_PackDetail_Broadcast_etsk_UOM").hide();
					

					$("#AlacarteDropdwnDiv_etsk").empty();
					$('#alacartePacks_etsk').hide();
					$("#TSAccSetUpPackSel_PackDetail_Alacarte_etsk_UOM").hide();
				*/	
			/**filter CR code ends */		
					CommonFunctions.changePage("#TSAccSetUpLanding_etsk");
				}
			
				
				/**ends */
				/*
				var selectedAllUniquePacks = [];
				
					$.each(res.selectedPacks, function(i, el){
						
						if($.inArray(el, selectedAllUniquePacks) === -1) selectedAllUniquePacks.push(el);
					});
					
					selectedAllPacks=[];
					for(var k=0;k<selectedAllUniquePacks.length;k++){
						selectedAllPacks.push(selectedAllUniquePacks[k].PACK_NAME);
					}
					
					
					$('#selctedPacksDisplayPrimaryAndRepush_etskRepush').empty();
					var temp=$('<ul data-role="listview"  >');
					  
					 var AddPrice=0;
					  for(var i = 0; i < selectedAllPacks.length; i++)
					  {	
						  if(i==0){
							  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
							  
						  }else{
							  
							  var x=selectedAllPacks[i].split("~");
							  //alert("x"+JSON.stringify(x));
							   AddPrice=parseFloat(AddPrice)+parseFloat(x[x.length-1].substring(4, x[x.length-1].length));
							   
							   //alert("AddPrice"+AddPrice);
							  temp.append('<li class="item SelectedPacksBinge"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
									  + selectedAllPacks[i]+
										'" name="'
										+ selectedAllPacks[i]
										+ '" data-theme="c" id="Binge-ID-'+selectedAllPacks[i]+'"><label for="Binge-ID-'+selectedAllPacks[i]+'" style="color:black;">'
								  +selectedAllPacks[i]
							  
								  + '</label></li>');
						  }
				  
							  
					  }
					  
					  */ 
					
					  
			};
				
				
				
			$(document).on('click', '#TSAccSetUpPackSel_Save_rental_etskRepush',function(e){
				/* CR-54377 bingeplus code starts */
				var parameters=[accountSetupEtskObj.bookingFrmNumber,accountSetupEtskObj.subID,getETSKLoginUserName(),selectedAllPacksCategoryETSK];
				/* CR-54377 bingeplus code ends */
				/**etskRepushConfirm  */
				accountSetupEtskObj.etskRepushConfirmFunc(configObj.adapter.HttpETSKAdapter, configObj.procedure.etskRepushConfirm, parameters);
				
			});	

			accountSetupEtskFunc.prototype.etskRepushConfirmFunc = function(adapterName, procedureName, parameters){
				serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.etskRepushConfirm);
			};	
			accountSetupEtskFunc.prototype.etskRepushConfirmFailure = function(res){
						
				showAlert("error",res.errorMessage);
			};
			accountSetupEtskFunc.prototype.doetskConfirmSuccess= function(res){
				
				setTimeout(function(){
					$("#TSAccSetUpLanding_etskRepushPopupOk .ui-btn-text").text(selectedLang['OK']);
					$("#TSAccSetUpLanding_etskRepushPopupCancel .ui-btn-text").text(selectedLang['cancel']);
				
					showAlert("message", res.message,function(e){
						e.stopImmediatePropagation();
					});
				},50);
			};

			$(document).on( 'click','#etskRepushCancel',function(){ 
				$("#etskRepushBookingFormNo").val("");
				CommonFunctions.changePage('#TSLanding');
			});

/***code added by Suresh restricting for pincode maxlength starts*/
			$(document).on("keypress","#TSAccSetUpDetails_Pincode_etsk,#TSAccSetUpDetails_Pincode_PartnerQuote,#mobNumberOTPValidate",function(e){
				e.stopImmediatePropagation();
				var val = $(this).val();
				if(validationObj.isMaxLenght(e, this.id, configObj.maxLenght.pincode))
				{
					validationObj.isNumber(e, val);
				}
			});
/**ends */


/***code added by Suresh starts*/

$(document).on( 'click','#TSAccSetUpDetails_Cancel_etsk',function(){ 
CommonFunctions.changePage('#TSLanding');
});

/**ends */

/***code added by Suresh restricting for special chars for booking form num starts*/
			$(document).on("keypress","#etskRepushBookingFormNo",function(e){
				e.stopImmediatePropagation();
				var val = $(this).val();
				validationObj.isAlphanumericChk(e, val);
			}); 
/**ends */

/**Code added by Suresh Starts for applyFilter Btn */
$(document).on('change', '#checkbox-choice-others,#checkbox-choice-gujarati,#checkbox-choice-tamil,#checkbox-choice-malayalam,#checkbox-choice-punjabi,#checkbox-choice-bengali,#checkbox-choice-english,#checkbox-choice-odia,#checkbox-choice-telugu,#checkbox-choice-hindi,#checkbox-choice-kannada,#checkbox-choice-marathi,#checkbox-choice-bangla',function() {

if($(this).attr('id') == "checkbox-choice-others")
{
checkboxLangVal="Others";
}
if($(this).attr('id') == "checkbox-choice-gujarati")
{
checkboxLangVal="Gujarati";
}
if($(this).attr('id') == "checkbox-choice-tamil")
{
checkboxLangVal="Tamil";
}
if($(this).attr('id') == "checkbox-choice-malayalam")
{
checkboxLangVal="Malayalam";
}
if($(this).attr('id') == "checkbox-choice-punjabi")
{
checkboxLangVal="Punjabi";
}
if($(this).attr('id') == "checkbox-choice-bengali")
{
checkboxLangVal="Bengali";
}
if($(this).attr('id') == "checkbox-choice-english")
{
checkboxLangVal="English";
}
if($(this).attr('id') == "checkbox-choice-odia")
{
checkboxLangVal="Odia";
}
if($(this).attr('id') == "checkbox-choice-telugu")
{
checkboxLangVal="Telugu";
}
if($(this).attr('id') == "checkbox-choice-hindi")
{
checkboxLangVal="Hindi";
}
if($(this).attr('id') == "checkbox-choice-kannada")
{
checkboxLangVal="Kannada";
}
if($(this).attr('id') == "checkbox-choice-marathi")
{
checkboxLangVal="Marathi";
}
if($(this).attr('id') == "checkbox-choice-bangla")
{
checkboxLangVal="Bangla";
}
var found = jQuery.inArray(checkboxLangVal, bfrApplyFilterLang);
if($(this).is(":checked")){
console.log(found);
if (found == -1) {
	// Element was not found, add it.
	bfrApplyFilterLang.push(checkboxLangVal);
}
}
else
{
if (found >= 0) {
	// Element was found, remove it.
	bfrApplyFilterLang.splice(found, 1);
}
}
console.log("bfrApplyFilterLang "+bfrApplyFilterLang);
});

$(document).on('change', '#checkbox-choice-BengaliRegional,#checkbox-choice-EnglishEntertainment,#checkbox-choice-EnglishMovies,#checkbox-choice-Entertainment,#checkbox-choice-HindiEntertainment,#checkbox-choice-HindiMovies,#checkbox-choice-Kids,#checkbox-choice-KnowledgeAndLifestyle,#checkbox-choice-Movies,#checkbox-choice-Music,#checkbox-choice-News,#checkbox-choice-Others,#checkbox-choice-PunjabiRegional,#checkbox-choice-Spiritual,#checkbox-choice-Sports,#checkbox-choice-TataSkyServices',function() {
if($(this).attr('id') == "checkbox-choice-BengaliRegional")
{
checkboxGenreVal="Bengali Regional";
}
if($(this).attr('id') == "checkbox-choice-EnglishEntertainment")
{
checkboxGenreVal="English Entertainment";
}
if($(this).attr('id') == "checkbox-choice-EnglishMovies")
{
checkboxGenreVal="English Movies";
}
if($(this).attr('id') == "checkbox-choice-Entertainment")
{
checkboxGenreVal="Entertainment";
}
if($(this).attr('id') == "checkbox-choice-HindiEntertainment")
{
checkboxGenreVal="Hindi Entertainment";
}
if($(this).attr('id') == "checkbox-choice-HindiMovies")
{
checkboxGenreVal="Hindi Movies";
}
if($(this).attr('id') == "checkbox-choice-Kids")
{
checkboxGenreVal="Kids";
}
if($(this).attr('id') == "checkbox-choice-KnowledgeAndLifestyle")
{
checkboxGenreVal="Knowledge and Lifestyle";
}
if($(this).attr('id') == "checkbox-choice-Movies")
{
checkboxGenreVal="Movies";
}
if($(this).attr('id') == "checkbox-choice-Music")
{
checkboxGenreVal="Music";
}
if($(this).attr('id') == "checkbox-choice-News")
{
checkboxGenreVal="News";
}
if($(this).attr('id') == "checkbox-choice-Others")
{
checkboxGenreVal="Others";
}
if($(this).attr('id') == "checkbox-choice-PunjabiRegional")
{
checkboxGenreVal="Punjabi Regional";
}
if($(this).attr('id') == "checkbox-choice-Spiritual")
{
checkboxGenreVal="Spiritual";
}
if($(this).attr('id') == "checkbox-choice-Sports")
{
checkboxGenreVal="Sports";
}
if($(this).attr('id') == "checkbox-choice-TataSkyServices")
{
checkboxGenreVal="Tata Sky Services";
}
var found = jQuery.inArray(checkboxGenreVal, bfrApplyFilterGenre);
if($(this).is(":checked")){
console.log(found);
if (found == -1) {
	// Element was not found, add it.
	bfrApplyFilterGenre.push(checkboxGenreVal);
}
}
else
{
if (found >= 0) {
	// Element was found, remove it.
	bfrApplyFilterGenre.splice(found, 1);
}
}
console.log("bfrApplyFilterGenre "+bfrApplyFilterGenre);
});

$(document).on('change', '#checkbox-choice-Hd,#checkbox-choice-StandardDefinition',function() {
if($(this).attr('id') == "checkbox-choice-Hd")
{
checkboxContentVal="HD";
}
if($(this).attr('id') == "checkbox-choice-StandardDefinition")
{
checkboxContentVal="SD";
}
var found = jQuery.inArray(checkboxContentVal, bfrApplyFilterContent);
if($(this).is(":checked")){
console.log(found);
if (found == -1) {
	// Element was not found, add it.
	bfrApplyFilterContent.push(checkboxContentVal);
}
}
else
{
if (found >= 0) {
	// Element was found, remove it.
	bfrApplyFilterContent.splice(found, 1);
}
}
console.log("bfrApplyFilterContent "+bfrApplyFilterContent);
});

$(document).on('click', '#applyFilterBtn', function(){
// var applyFilterLang=[];
// var applyFilterGenre=[];
// var applyFilterContent=[];
// var bfrApplyFilterLang;
// var bfrApplyFilterGenre;
// var bfrApplyFilterContent;	
applyFilterLang=JSON.parse(JSON.stringify(bfrApplyFilterLang));
applyFilterGenre=JSON.parse(JSON.stringify(bfrApplyFilterGenre));
applyFilterContent=JSON.parse(JSON.stringify(bfrApplyFilterContent));
console.log("applyFilterLang "+applyFilterLang);
console.log("applyFilterGenre "+applyFilterGenre);
console.log("applyFilterContent "+applyFilterContent);

$("#PopularDropdwnDiv_etsk").empty();
$('#popularPacks_etsk').hide();
$("#TSAccSetUpPackSel_PackDetail_Popular_etsk_UOM").hide();

$("#TataskyDropdwnDiv_etsk").empty();
$('#tataskyPacks_etsk').hide();
$("#TSAccSetUpPackSel_PackDetail_Tatasky_etsk_UOM").hide();

$("#BroadcastDropdwnDiv_etsk").empty();
$('#broadcastPacks_etsk').hide();
$("#TSAccSetUpPackSel_PackDetail_Broadcast_etsk_UOM").hide();

$("#AlacarteDropdwnDiv_etsk").empty();
$('#alacartePacks_etsk').hide();
$("#TSAccSetUpPackSel_PackDetail_Alacarte_etsk_UOM").hide();

/*Binge plus  payable cr starts*/
$("#BingeplusDropdwnDiv_etsk").empty();
$('#bingePacksplus_etsk').hide();
$("#TSAccSetUpPackSel_PackDetail_Bingeplus_etsk_UOM").hide();
/*Binge plus  payable cr ends*/

$("#BingeDropdwnDiv_etsk").empty();
$('#bingePacks_etsk').hide();
$("#TSAccSetUpPackSel_PackDetail_Binge_etsk_UOM").hide();

//	$("#TSAccSetUpPackSel_PackName_Popular_etsk").find('option:eq(0)').prop('selected', true);
$('#TSAccSetUpPackSel_PackName_Popular_etsk').val($('#TSAccSetUpPackSel_PackName_Popular_etsk').find('option').first().val());
//	$("#TSAccSetUpPackSel_PackName_Popular_etsk").prepend("<option value='' selected >Select New Customer Best Offers Category</option>");
$("#TSAccSetUpPackSel_PackName_Popular_etsk").selectmenu();
$("#TSAccSetUpPackSel_PackName_Popular_etsk").selectmenu("refresh");

$('#TSAccSetUpPackSel_PackName_Tatasky_etsk').val($('#TSAccSetUpPackSel_PackName_Tatasky_etsk').find('option').first().val());
//	$("#TSAccSetUpPackSel_PackName_Tatasky_etsk").prepend("<option value='' selected >Select TataSky Bouquets Category</option>");
$("#TSAccSetUpPackSel_PackName_Tatasky_etsk").selectmenu();
$("#TSAccSetUpPackSel_PackName_Tatasky_etsk").selectmenu("refresh");

$('#TSAccSetUpPackSel_PackName_Broadcast_etsk').val($('#TSAccSetUpPackSel_PackName_Broadcast_etsk').find('option').first().val());
//	$("#TSAccSetUpPackSel_PackName_Broadcast_etsk").prepend("<option value='' selected >Select BroadCaster Bouquets Category</option>");
$("#TSAccSetUpPackSel_PackName_Broadcast_etsk").selectmenu();
$("#TSAccSetUpPackSel_PackName_Broadcast_etsk").selectmenu("refresh");

$('#TSAccSetUpPackSel_PackName_Alacarte_etsk').val($('#TSAccSetUpPackSel_PackName_Alacarte_etsk').find('option').first().val());
//	$("#TSAccSetUpPackSel_PackName_Alacarte_etsk").prepend("<option value='' selected >Select Alacarte Channels Category</option>");
$("#TSAccSetUpPackSel_PackName_Alacarte_etsk").selectmenu();
$("#TSAccSetUpPackSel_PackName_Alacarte_etsk").selectmenu("refresh");

/*Binge plus  payable cr starts*/
$('#TSAccSetUpPackSel_PackName_Bingeplus_etsk').val($('#TSAccSetUpPackSel_PackName_Bingeplus_etsk').find('option').first().val());
$("#TSAccSetUpPackSel_PackName_Bingeplus_etsk").selectmenu();
$("#TSAccSetUpPackSel_PackName_Bingeplus_etsk").selectmenu("refresh");
/*Binge plus  payable cr ends*/

$('#TSAccSetUpPackSel_PackName_Binge_etsk').val($('#TSAccSetUpPackSel_PackName_Binge_etsk').find('option').first().val());
$("#TSAccSetUpPackSel_PackName_Binge_etsk").selectmenu();
$("#TSAccSetUpPackSel_PackName_Binge_etsk").selectmenu("refresh");

	/**FILTER PARTNER QUOTE CODE STARTS */
	$("#PopularDropdwnDiv_etsk_PQ").empty();
	$('#popularPacks_etsk_PQ').hide();
	$("#TSAccSetUpPackSel_PackDetail_Popular_etsk_UOM_PQ").hide();

	$("#TataskyDropdwnDiv_etsk_PQ").empty();
	$('#tataskyPacks_etsk_PQ').hide();
	$("#TSAccSetUpPackSel_PackDetail_Tatasky_etsk_UOM_PQ").hide();

	$("#BroadcastDropdwnDiv_etsk_PQ").empty();
	$('#broadcastPacks_etsk_PQ').hide();
	$("#TSAccSetUpPackSel_PackDetail_Broadcast_etsk_UOM_PQ").hide();

	$("#AlacarteDropdwnDiv_etsk_PQ").empty();
	$('#alacartePacks_etsk_PQ').hide();
	$("#TSAccSetUpPackSel_PackDetail_Alacarte_etsk_UOM_PQ").hide();

	$("#BingeDropdwnDiv_etsk_PQ").empty();
	$('#bingePacks_etsk_PQ').hide();
	$("#TSAccSetUpPackSel_PackDetail_Binge_etsk_UOM_PQ").hide();


	$('#TSAccSetUpPackSel_PackName_Popular_etsk_PQ').val($('#TSAccSetUpPackSel_PackName_Popular_etsk_PQ').find('option').first().val());
	$("#TSAccSetUpPackSel_PackName_Popular_etsk_PQ").selectmenu();
	$("#TSAccSetUpPackSel_PackName_Popular_etsk_PQ").selectmenu("refresh");

	$('#TSAccSetUpPackSel_PackName_Tatasky_etsk_PQ').val($('#TSAccSetUpPackSel_PackName_Tatasky_etsk_PQ').find('option').first().val());
	$("#TSAccSetUpPackSel_PackName_Tatasky_etsk_PQ").selectmenu();
	$("#TSAccSetUpPackSel_PackName_Tatasky_etsk_PQ").selectmenu("refresh");

	$('#TSAccSetUpPackSel_PackName_Broadcast_etsk_PQ').val($('#TSAccSetUpPackSel_PackName_Broadcast_etsk_PQ').find('option').first().val());
	$("#TSAccSetUpPackSel_PackName_Broadcast_etsk_PQ").selectmenu();
	$("#TSAccSetUpPackSel_PackName_Broadcast_etsk_PQ").selectmenu("refresh");

	$('#TSAccSetUpPackSel_PackName_Alacarte_etsk_PQ').val($('#TSAccSetUpPackSel_PackName_Alacarte_etsk_PQ').find('option').first().val());
	$("#TSAccSetUpPackSel_PackName_Alacarte_etsk_PQ").selectmenu();
	$("#TSAccSetUpPackSel_PackName_Alacarte_etsk_PQ").selectmenu("refresh");
	
	$('#TSAccSetUpPackSel_PackName_Binge_etsk_PQ').val($('#TSAccSetUpPackSel_PackName_Binge_etsk_PQ').find('option').first().val());
	$("#TSAccSetUpPackSel_PackName_Binge_etsk_PQ").selectmenu();
	$("#TSAccSetUpPackSel_PackName_Binge_etsk_PQ").selectmenu("refresh");
	/**FILTER PARTNERQUOTE CODE ENDS */

$('#filterPackSel').modal('hide');
});

$(document).on('click', '#resetFilterBtn', function(){
applyFilterLang.length=0;
applyFilterGenre.length=0;
applyFilterContent.length=0;
bfrApplyFilterLang.length=0;
bfrApplyFilterGenre.length=0;
bfrApplyFilterContent.length=0;

console.log("bfrApplyFilterLang "+bfrApplyFilterLang);
console.log("bfrApplyFilterGenre "+bfrApplyFilterGenre);
console.log("bfrApplyFilterContent "+bfrApplyFilterContent);
console.log("applyFilterLang "+applyFilterLang);
console.log("applyFilterGenre "+applyFilterGenre);
console.log("applyFilterContent "+applyFilterContent);

$('#checkbox-choice-others,#checkbox-choice-gujarati,#checkbox-choice-tamil,#checkbox-choice-malayalam,#checkbox-choice-punjabi,#checkbox-choice-bengali,#checkbox-choice-english,#checkbox-choice-odia,#checkbox-choice-telugu,#checkbox-choice-hindi,#checkbox-choice-kannada,#checkbox-choice-marathi,#checkbox-choice-bangla').prop('checked', false);
$('#checkbox-choice-BengaliRegional,#checkbox-choice-EnglishEntertainment,#checkbox-choice-EnglishMovies,#checkbox-choice-Entertainment,#checkbox-choice-HindiEntertainment,#checkbox-choice-HindiMovies,#checkbox-choice-Kids,#checkbox-choice-KnowledgeAndLifestyle,#checkbox-choice-Movies,#checkbox-choice-Music,#checkbox-choice-News,#checkbox-choice-Others,#checkbox-choice-PunjabiRegional,#checkbox-choice-Spiritual,#checkbox-choice-Sports,#checkbox-choice-TataSkyServices').prop('checked', false);
$('#checkbox-choice-Hd,#checkbox-choice-StandardDefinition').prop('checked', false);
/*
$("#PopularDropdwnDiv_etsk").empty();
$('#popularPacks_etsk').hide();
$("#TSAccSetUpPackSel_PackDetail_Popular_etsk_UOM").hide();

$("#TataskyDropdwnDiv_etsk").empty();
$('#tataskyPacks_etsk').hide();
$("#TSAccSetUpPackSel_PackDetail_Tatasky_etsk_UOM").hide();

$("#BroadcastDropdwnDiv_etsk").empty();
$('#broadcastPacks_etsk').hide();
$("#TSAccSetUpPackSel_PackDetail_Broadcast_etsk_UOM").hide();

$("#AlacarteDropdwnDiv_etsk").empty();
$('#alacartePacks_etsk').hide();
$("#TSAccSetUpPackSel_PackDetail_Alacarte_etsk_UOM").hide();

$("#BingeDropdwnDiv_etsk").empty();
$('#bingePacks_etsk').hide();
$("#TSAccSetUpPackSel_PackDetail_Binge_etsk_UOM").hide();

//	$("#TSAccSetUpPackSel_PackName_Popular_etsk").find('option:eq(0)').prop('selected', true);
$('#TSAccSetUpPackSel_PackName_Popular_etsk').val($('#TSAccSetUpPackSel_PackName_Popular_etsk').find('option').first().val());
//	$("#TSAccSetUpPackSel_PackName_Popular_etsk").prepend("<option value='' selected >Select New Customer Best Offers Category</option>");
$("#TSAccSetUpPackSel_PackName_Popular_etsk").selectmenu();
$("#TSAccSetUpPackSel_PackName_Popular_etsk").selectmenu("refresh");

$('#TSAccSetUpPackSel_PackName_Tatasky_etsk').val($('#TSAccSetUpPackSel_PackName_Tatasky_etsk').find('option').first().val());
//	$("#TSAccSetUpPackSel_PackName_Tatasky_etsk").prepend("<option value='' selected >Select TataSky Bouquets Category</option>");
$("#TSAccSetUpPackSel_PackName_Tatasky_etsk").selectmenu();
$("#TSAccSetUpPackSel_PackName_Tatasky_etsk").selectmenu("refresh");

$('#TSAccSetUpPackSel_PackName_Broadcast_etsk').val($('#TSAccSetUpPackSel_PackName_Broadcast_etsk').find('option').first().val());
//	$("#TSAccSetUpPackSel_PackName_Broadcast_etsk").prepend("<option value='' selected >Select BroadCaster Bouquets Category</option>");
$("#TSAccSetUpPackSel_PackName_Broadcast_etsk").selectmenu();
$("#TSAccSetUpPackSel_PackName_Broadcast_etsk").selectmenu("refresh");

$('#TSAccSetUpPackSel_PackName_Alacarte_etsk').val($('#TSAccSetUpPackSel_PackName_Alacarte_etsk').find('option').first().val());
//	$("#TSAccSetUpPackSel_PackName_Alacarte_etsk").prepend("<option value='' selected >Select Alacarte Channels Category</option>");
$("#TSAccSetUpPackSel_PackName_Alacarte_etsk").selectmenu();
$("#TSAccSetUpPackSel_PackName_Alacarte_etsk").selectmenu("refresh");

$('#TSAccSetUpPackSel_PackName_Binge_etsk').val($('#TSAccSetUpPackSel_PackName_Binge_etsk').find('option').first().val());
$("#TSAccSetUpPackSel_PackName_Binge_etsk").selectmenu();
$("#TSAccSetUpPackSel_PackName_Binge_etsk").selectmenu("refresh");

$('#filterPackSel').modal('hide');
*/
});

/*
$(document).on('click', '#filterClose', function(){
$('#filterPackSel').modal('hide');
});
*/

/**Code ends */		

/**Code added by Suresh Starts for applyFilter Btn */
/*
$(document).on('click', '#applyFilterBtn', function(){
//applyFilterLang
//applyFilterGenre
//applyFilterContent


});

$(document).on('change', 'input:radio[name=filterLanguage]',function() {
alert("filterLanguage "+ this.value);
pushToFilter=false
for(var i=0;i<applyFilterLang.length;i++)
{
if(applyFilterLang[i]==this.value)
{
	pushToFilter=true;
}

}
if(pushToFilter)
{
applyFilterLang.push(this.value)
}	
});

$(document).on('change', 'input:checkbox[name=filterGenre]',function() {
alert("filterGenre "+ this.value);
applyFilterGenre.push(this.value);
});


$(document).on('change', 'input:radio[name=filterTvType]',function() {
alert("filterTvType "+ this.value);
applyFilterContent.push(this.value);
});
*/
/**Code ends */

/*etsk multi tv CR starts*/
//accountSetupEtskObj.autoMonthlyPackSel()
accountSetupEtskFunc.prototype.autoMonthlyPackSel=function()
{
	basePackAmountTrai=0;
				finalAmountTrai=0;
				CommonFunctions.resetFields();
				 $("#TSAccSetUpPackSel_Save_etsk").hide();
				 $("#TSAccSetUpPackSel_Save_rental_etsk").show();
				 $('#TSDemoAccSetUpPackSel_etsk').hide();
					$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
					$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
					

					 var checkboxes = document.getElementsByTagName('input');
				 
						 for (var i = 0; i < checkboxes.length; i++) {
							
							 if (checkboxes[i].type == 'checkbox') {
								 checkboxes[i].checked = false;
							 }
						 }
						 selectedAllPacks=[];

						 /*bingeplus change starts suresh*/
						selectedAllPacksCategoryETSK=[];
						/*bingeplus change ends suresh*/
				
				//end
				
				
				
				var offerCat=$("#TSAccSetUpPackSel_OfferName_etsk").val(); 
				var offerUom=$("#TSAccSetUpPackSel_Uom_etsk").val(); 
				$("#TSAccSetUpPackSel_PackName_etsk").attr("disabled",false);
				var packData = offerCatWithPackagetrai[offerCat];
				var package_Name="";
				
				var sortArray = packData;
				sortArray.sort(function(a,b) {
					if ( a.packName < b.packName )
						return -1;
					if ( a.packName > b.packName )
						return 1;
					return 0;
				} );


				packData=sortArray;
				for(var i=0;i<packData.length;i++){
					if (packData[i].uom == offerUom)  //added by ganesh for CR 14791
					{
				 package_Name = package_Name+"<option name="+"'"+packData[i].productLine+"'"+" value="+"'"+packData[i].pricePt+"'"+">"+packData[i].packName+"</option>";
					}
					
				}
				$("#TSAccSetUpPackSel_PackName_etsk").val("");
				$("#TSAccSetUpPackSel_PackName_etsk option[value='']").prop("selected", true);
				$("#TSAccSetUpPackSel_PackName_etsk").selectmenu("refresh");
				$('#TSAccSetUpPackSel_PackName_etsk').empty();
				$("#TSAccSetUpPackSel_PackName_etsk").html("").append(package_Name);
			/**The following code commented by Suresh for Filter CR */	
			//	$("#TSAccSetUpPackSel_PackName_etsk").prepend("<option value='' selected>Select DD FTA Pack</option>");
			//	$("#TSAccSetUpPackSel_PackName_etsk option[value='']").prop("selected", true);
			/**Comment ends */
			/**The following code added by Suresh for Filter CR */	
				$('#TSAccSetUpPackSel_PackName_etsk').val($('#TSAccSetUpPackSel_PackName_etsk').find('option').first().val());
				//$("#TSAccSetUpPackSel_PackName_etsk").selectmenu();
				$("#TSAccSetUpPackSel_PackName_etsk").selectmenu("refresh");
			/**code ends */

			/**The following code added by Suresh for Filter CR */
					
			basePackAmountTrai=0;
			finalAmountTrai=0;
			CommonFunctions.resetFields();
			valueRechargePopulate=0;
			$('#TSAccSetUpPackSel_RechargeAmount_etsk').val("0");
		
			
			 $("#TSAccSetUpPackSel_Save_etsk").hide();
			 $("#TSAccSetUpPackSel_Save_rental_etsk").show();
			 $('#TSDemoAccSetUpPackSel_etsk').hide();
				$('#TSAccSetUpPackSel_GrandPriceLabel_etsk').hide();
				$('#TSAccSetUpPackSel_RechargeAmount_etsk').hide();
				
				
				
			var checkboxes = document.getElementsByTagName('input');

				for (var i = 0; i < checkboxes.length; i++) {
				   
					if (checkboxes[i].type == 'checkbox') {
						checkboxes[i].checked = false;
					}
				}

				selectedAllPacks=[];

				/*bingeplus change starts suresh*/
				selectedAllPacksCategoryETSK=[];
				/*bingeplus change ends suresh*/
				

			
			$("#selctedPacksDisplayPrimaryAndRepush_etsk").empty();
			productLine=$(this).find('option:selected').attr("name");
			//alert("productLine"+productLine);
			pricePointPackage=0;
			valueRechargePopulate=0;
			pricePointPackage=$("#TSAccSetUpPackSel_PackName_etsk").val();

			if(pricePointPackage=="")
			{
				pricePointPackage=0;
			}
			//old
			 //basePackAmountTrai=parseFloat(pricePointPackage)-parseInt(pricepointTSKPrice)+tskValue;
			 basePackAmountTrai=parseFloat(pricePointPackage)+tskValue;
			 finalAmountTrai=basePackAmountTrai;
		  
			
			//old
			//valueRechargePopulate=parseFloat(sumAddOn_popular)+parseFloat(sumAddOn_tatasky)+parseFloat(sumAddOn_broadcast)+parseFloat(sumAddOn_alacarte)+parseFloat(pricePointPackage)-parseInt(pricepointTSKPrice);
			 valueRechargePopulate=parseFloat(sumAddOn_popular)+parseFloat(sumAddOn_tatasky)+parseFloat(sumAddOn_broadcast)+parseFloat(sumAddOn_alacarte)+parseFloat(pricePointPackage)+parseFloat(sumAddOn_bingeplus /*Binge plus  payable cr starts-ends*/);
			if(valueRechargePopulate<=0)
			{
				valueRechargePopulate=0;
			}

	
			
			$("#TSAccSetUpPackSel_RechargeAmount_etsk").val(finalAmountTrai);
		//code here
		if(quotationModPincode_etsk)
		{
			var temp=$('<ul data-role="listview">');
			//var temp="";
			//var AddPrice=0;
			selectedAllPacks=glbSelectedPacksArrayPQ_etsk;
			selectedAllPacksCategoryETSK=glbSelectedPacksCategoryArrayPQ_etsk;

			for(var i = 0; i <selectedAllPacks.length; i++)
			{

				if(i==0){
					temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
					
				}else{
					
				  var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
				  if(subPackStore[selectedAllPacks[i]]) {
					  for(var subPack in subPackStore[selectedAllPacks[i]]) {
						  subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
					  }
				  }
				  subPackVar += '</div>';
  
				  var temp2 = $('<li class="item SelectedPacksPopular">');
		
					temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							+ selectedAllPacks[i]+
							  '" name="'
							  + selectedAllPacks[i]
							  + '" data-theme="c" id="SelectedPacks-'+selectedAllPacks[i]+'"><label for="SelectedPacks-'+selectedAllPacks[i]+'" style="color:black;">'
						+selectedAllPacks[i]
							/*+" - Rs. "
							  +selectedAllPacks[i].pricePt*/
						+ '</label>');// + subPackVar + '</li>');
				  
				  temp2.append(subPackVar);
				  temp.append(temp2);
				}
				
			}
		
			$('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
			
			 $('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');

		}
		else
		{	
			selectedAllPacks=[];

			/*bingeplus change starts suresh*/
			selectedAllPacksCategoryETSK=[];
			/*bingeplus change ends suresh*/

			screenThreeSelf1etsk.packageName=$("#TSAccSetUpPackSel_PackName_etsk option:selected").text();
			
			
			selectedAllPacks.push(screenThreeSelf1etsk.packageName);
			/*bingeplus change starts suresh*/
			selectedAllPacksCategoryETSK.push(screenThreeSelf1etsk.packageName+"~"+"BasicPacks");
			/*bingeplus change ends suresh*/
			
			
			//shiva
			if(basePack==""){
				
				selectedAllPacks.unshift(screenThreeSelf1etsk.packageName);
				basePack=screenThreeSelf1etsk.packageName;
			}else{
				
				basePack=screenThreeSelf1etsk.packageName;
				selectedAllPacks.shift();
				selectedAllPacks.unshift(basePack);
			}
			var selectedAllUniquePacks=[];
			$.each(selectedAllPacks, function(i, el){
				
				if($.inArray(el, selectedAllUniquePacks) === -1) selectedAllUniquePacks.push(el);
			});
			
		
			selectedAllPacks=[];
			
			for(var k=0;k<selectedAllUniquePacks.length;k++){
				selectedAllPacks.push(selectedAllUniquePacks[k]);
			}

			/*need to chk this flow*/
			/*bingeplus change starts suresh*/
			var selectedAllPacksCategoryUniquePacksETSK = [];
			$.each(selectedAllPacksCategoryETSK, function(i, elCt){
				if($.inArray(elCt, selectedAllPacksCategoryUniquePacksETSK) === -1) selectedAllPacksCategoryUniquePacksETSK.push(elCt);
			});
			
			selectedAllPacksCategoryETSK=[];
			for(var k=0;k<selectedAllPacksCategoryUniquePacksETSK.length;k++){
				selectedAllPacksCategoryETSK.push(selectedAllPacksCategoryUniquePacksETSK[k]);
			}
			/*bingeplus change ends suresh*/
		
			  
			  var temp=$('<ul data-role="listview">');
			  //var temp="";
			  //var AddPrice=0;
			  for(var i = 0; i <selectedAllPacks.length; i++)
			  {

				  if(i==0){
					  temp.append( '<li class="item"><h3>' + selectedAllPacks[i] + '</h3></li>');
					  
				  }else{
					  
					var subPackVar = '<div style="background: rgb(225, 225, 225); margin: 0% 5%; display: block;" class='+selectedAllPacks[i].split(' -')[0].replaceAll(' ','-')+'>';
					if(subPackStore[selectedAllPacks[i]]) {
						for(var subPack in subPackStore[selectedAllPacks[i]]) {
							subPackVar += '<li class="item"><i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px;transform:translateY(5px);top:auto;" id="infoTraiPopular" aria-hidden="true" name ="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'" value="'+subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+'"></i><label style="color:black;margin-left:10px;"><span class="ui-btn-inner" style="padding:0.2em 20px !important;"><span class="ui-btn-text">' +subPackStore[selectedAllPacks[i]][subPack].PACK_FRIENDLY_NAME+ '</span></span></label></li>';
						}
					}
					subPackVar += '</div>';
	
					var temp2 = $('<li class="item SelectedPacksPopular">');
	
					  temp2.append('<i type="block" data-other-attr="XX" class="fa fa-info-circle" style="font-size:24px" id="infoTraiSelectPacks" aria-hidden="true" name ="'+selectedAllPacks[i]+'" value="'+selectedAllPacks[i]+'"></i><input type="checkbox"  data-iconpos="right"  class="hidden-checkbox btn-add"  value="'
							  + selectedAllPacks[i]+
								'" name="'
								+ selectedAllPacks[i]
								+ '" data-theme="c" id="SelectedPacks-'+selectedAllPacks[i]+'"><label for="SelectedPacks-'+selectedAllPacks[i]+'" style="color:black;">'
						  +selectedAllPacks[i]
							  /*+" - Rs. "
								+selectedAllPacks[i].pricePt*/
						  + '</label>');// + subPackVar + '</li>');
					
					temp2.append(subPackVar);
					temp.append(temp2);
				  }
				  
			  }
		  
			  $('#selctedPacksDisplayPrimaryAndRepush_etsk').append(temp);
			  
			   $('#selctedPacksDisplayPrimaryAndRepush_etsk').trigger('create');

	}
};
/*etsk multi tv CR ends*/


$("input[name='reachargeamtetsk']").change(function(){
	var amt=$("input[name='reachargeamtetsk']:checked").val();
	
	$('#TSAccSetUpPackSel_RechargeAmount_etsk').val(amt);

	var selId = $("input[name='reachargeamtetsk']:checked").prop('id');

	if(selId == 'flexirecetsk') {
		$("#TSAccSetUpPackSel_RechargeAmount_etsk").prop( "disabled", true );
		flexiPlan2=12;
	} else if(selId == 'flexirecetsk1') {
		$("#TSAccSetUpPackSel_RechargeAmount_etsk").prop( "disabled", true );
		flexiPlan2=6;
	} else if(selId == 'flexirecetsk2') {
		$("#TSAccSetUpPackSel_RechargeAmount_etsk").prop( "disabled", false );
		flexiPlan2=0;
	}

});
/*GET DAS CR changes start*/
$(document).on("change","#TSAccSetUpDetails_Town_etsk",function(e){
	//accountSetupEtskObj=new accountSetupEtskFunc();
 
 
			var locality_etsk_reg = $("#TSAccSetUpDetails_Town_etsk").val();
			pincode=$("#TSAccSetUpDetails_Pincode_etsk").val();
			// if(pincode != null && pincode !="" && pincode != undefined)
			// {
			// 	if(pincode.length !== 6)
			// 	{
 
			// 		showAlert("alert",Messages.validPincode);
			// 		return;
			// 		//alert("Please enter the valid pincode");
			// 	}
			// }
			// else{
			// 	showAlert("alert",Messages.emptyPincode);
			// 	return;
			// }
				if(locality_etsk_reg == ''){
					$("#DAS_etsk_value").hide();
						return;
					}
		       else{
				$("#DAS_etsk_value").show();
				var parameters=[pincode,locality_etsk_reg];
				accountSetupEtskObj.getDASdetailsetsk_reg(configObj.adapter.HttpEAIBOTAdapterNewApi, configObj.procedure.getDAS_reg, parameters);

			}
 
 
		});
		accountSetupEtskFunc.prototype.getDASdetailsetsk_reg = function(adapterName, procedureName, parameters){
			serviceObj.callAdapter(adapterName, procedureName, parameters, configObj.modules.getDAS_reg);
		};
		accountSetupEtskFunc.prototype.getDASdetailsetsk_regSuccess = function(res){
			console.log(res);
$("div").scrollTop(850);
			if(res.errorCode == "NO_DAS"){
				// showAlert("alert",res.errorMessage);
				$("#DAS_etsk_value").html('DAS SEGMENT: '+res.errorMessage);
			}else{
				$("#DAS_etsk_value").empty();
				$("#DAS_etsk_value").html('DAS SEGMENT: '+res.Details[0].ATTRIB_46);
			}
		}
		accountSetupEtskFunc.prototype.getDASdetailsetsk_regCallFailure = function(res){
			console.log(res);
$("div").scrollTop(850);
			$("#DAS_etsk_value").empty();
			// showAlert("alert",res.errorMessage);
			$("#DAS_etsk_value").html(res.errorMessage);
		}
		/*GET DAS CR changes end*/
/* Town list alphabetical changes starts */	
		function filterTownNameSearchETSK() {
			var keyword = document.getElementById("filterTownNameSearchOptionetsk").value;
			var select = document.getElementById("TSAccSetUpDetails_Town_etsk");
			for (var i = 0; i < select.length; i++) {
				var txt = select.options[i].text;
				if (!txt.toLowerCase().match(keyword.toLowerCase())) {
					$(select.options[i]).attr('disabled', 'disabled').hide();
				} else {
					$(select.options[i]).removeAttr('disabled').show();
				}
		
			}
		}
/* Town list alphabetical changes ends */	